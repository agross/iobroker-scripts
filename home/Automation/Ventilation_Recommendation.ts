import {
  combineLatest,
  EMPTY,
  Observable,
  of,
  distinctUntilChanged,
  filter,
  map,
  switchMap,
  tap,
} from 'rxjs';

interface VentilationState {
  inside: number;
  outside: number;
  notify: boolean;
}

const config = {
  insideSelector:
    'state[id=hm-rpc.*.ACTUAL_TEMPERATURE]{CONTROL=HEATING_CONTROL_HMIP.TEMPERATURE}',

  outsideSelector: 'state[id=zigbee.0.00158d0009cbba65.temperature]',
  windowIds: [
    'zigbee.0.00158d008d0a996e.opened', // Kitchen window
    'zigbee.0.00158d008d0a99a4.opened', // Living room window
  ],

  presenceId: '0_userdata.0.presence',
  heatingPeriodId: '0_userdata.0.Heating.period',

  insideThreshold: 25,
};

function temperatureSensor$(id: string): Observable<number> {
  return new Stream<number | undefined>(id, {
    map: ({ state }) => {
      const value = Number(state.val);
      if (!Number.isFinite(value)) {
        log(
          `Ignoring invalid temperature value for ${id}: ${state.val}`,
          'warn',
        );
        return undefined;
      }

      log(`${id}: ${value.toFixed(1)} °C`);
      return value;
    },
  }).stream.pipe(filter((value): value is number => value !== undefined));
}

function booleanState$(
  id: string,
  expectedValue: boolean,
): Observable<boolean> {
  return new Stream<boolean>(id, {
    map: ({ state }) => {
      log(`${id}: ${state.val}`);
      return state.val === expectedValue;
    },
  }).stream;
}

function aggregateTemperatures$(
  selector: string,
  description: string,
  aggregate: (values: number[]) => number,
): Observable<number> {
  const sensors = [...$(selector)].map(temperatureSensor$);
  if (sensors.length === 0) {
    throw new Error(`No ${description} sensors found.`);
  }

  return combineLatest(sensors).pipe(
    map(aggregate),
    distinctUntilChanged(),
    tap(value => log(`${description}: ${value.toFixed(1)} °C`)),
  );
}

function notify(inside: number, outside: number): void {
  Notify.mobile(
    `Lüften möglich.\n` +
      `Innen: ${inside.toFixed(1)} °C\n` +
      `Außen: ${outside.toFixed(1)} °C`,
  );
}

function allWindowsOpen$(): Observable<boolean> {
  const windows = config.windowIds.map(id =>
    existsState(id) ? new Stream<boolean>(id).stream : of(false),
  );
  return combineLatest(windows).pipe(
    map(values => values.every(value => value === true)),
    distinctUntilChanged(),
  );
}

function trackVentilation$(): Observable<VentilationState> {
  const presence$ = booleanState$(config.presenceId, true).pipe(
    tap(present =>
      log(
        present ? 'Ventilation tracking active' : 'Ventilation tracking paused',
      ),
    ),
  );

  const inside$ = aggregateTemperatures$(
    config.insideSelector,
    'Inside',
    values => Math.max(...values),
  );
  const outside$ = aggregateTemperatures$(
    config.outsideSelector,
    'Outside',
    values => Math.min(...values),
  );

  return combineLatest([presence$, inside$, outside$, allWindowsOpen$()]).pipe(
    map(([present, inside, outside, allWindowsOpen]): VentilationState => ({
      inside,
      outside,
      notify:
        present &&
        !allWindowsOpen &&
        inside > config.insideThreshold &&
        outside < inside,
    })),
    distinctUntilChanged(
      (previous, current) => previous.notify === current.notify,
    ),
    tap(result =>
      log(
        `Ventilation state changed: ${result.notify ? 'OPEN' : 'CLOSED'} ` +
          `(inside=${result.inside.toFixed(1)} °C, outside=${result.outside.toFixed(1)} °C)`,
      ),
    ),
    filter(result => result.notify),
  );
}

const subscription = new Stream<boolean>(config.heatingPeriodId).stream
  .pipe(
    switchMap(heatingPeriod =>
      heatingPeriod === false ? trackVentilation$() : EMPTY,
    ),
  )
  .subscribe(({ inside, outside }) => {
    log('Sending ventilation notification');
    notify(inside, outside);
  });

onStop(() => {
  subscription.unsubscribe();
  log('Ventilation tracker stopped');
});

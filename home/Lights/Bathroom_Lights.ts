import {
  BehaviorSubject,
  EMPTY,
  iif,
  distinctUntilChanged,
  distinctUntilKeyChanged,
  filter,
  map,
  shareReplay,
  switchMap,
  takeUntil,
  tap,
} from 'rxjs';
import { Temporal } from 'temporal-polyfill';

const config = {
  presence: 'hm-rpc.0.000C1A49A87471.1.PRESENCE_DETECTION_STATE',
  overriddenBy: 'scene.0.Bathroom.Lights_Bright',
  illumination: 'hm-rpc.0.000C1A49A87471.1.ILLUMINATION',
  illuminationThreshold: 20,
  turnOff: 'scene.0.Bathroom.Lights',
  determineScene: () => {
    const day = 'scene.0.Bathroom.Lights_Default';
    const dim = 'scene.0.Bathroom.Lights_Dim';
    const night = 'scene.0.Bathroom.Lights_Ultra_Dim';

    if (compareTime('23:00', '6:00', 'between')) {
      // If any light is on, use a brighter scene.
      if (getState('scene.0.Lights.All_Lights_Off').val !== true) {
        return dim;
      }

      return night;
    }

    // Before daylight between 6 and 7:30 AM, use dim unless Sonja is home on a weekday.
    if (compareTime('6:00', '7:30', 'between') && !isAstroDay()) {
      const dow = Temporal.Now.zonedDateTimeISO('Europe/Berlin').dayOfWeek;
      if (
        dow >= 1 &&
        dow <= 5 &&
        getState('ping.0.iobroker.mobile-phone-sonja').val === true
      ) {
        log("Bathroom: Sonja's morning routine");
        return day;
      }

      return dim;
    }

    return day;
  },
};

const presence = new Stream<boolean>(config.presence).stream;
const overridden = new BehaviorSubject(false);

// Remote_Control sends a command even when dimming already matched the bright scene.
// Scene feedback alone must never disable presence control.
on(
  {
    id: config.overriddenBy,
    from: 'system.adapter.javascript.0',
    ack: false,
    change: 'any',
    val: true,
  },
  () => {
    log('Bathroom lights overridden by switch');
    overridden.next(true);
  },
);

on({ id: config.turnOff, ack: true, val: false, change: 'any' }, () => {
  if (overridden.value) {
    log('Bathroom lights off, resuming presence control');
    overridden.next(false);
  }
});

const reactToPresence = presence.pipe(distinctUntilChanged(), shareReplay(1));

const turnOff = reactToPresence
  .pipe(
    filter(present => present === false && !overridden.value),
    tap(_ => {
      log('Bathroom unoccupied, turning off lights');
      setState(config.turnOff, false);
    }),
  )
  .subscribe();

const turnOn = reactToPresence
  .pipe(
    switchMap(present =>
      iif(
        () => {
          // If present, start monitoring illumination and turn on light
          // the first time it falls below the threshold.
          return present === true;
        },
        new Stream<number>(config.illumination).stream.pipe(
          takeUntil(overridden.pipe(filter(active => active))),
          map(x => {
            return {
              belowThreshold: x <= config.illuminationThreshold,
              illumination: x,
            };
          }),
          filter(x => x.belowThreshold),
          distinctUntilKeyChanged('belowThreshold'),
        ),
        EMPTY,
      ),
    ),
    map(x => {
      return { illumination: x.illumination, scene: config.determineScene() };
    }),
    tap(x => {
      log(`Bathroom occupied with ${x.illumination} lm, turning on ${x.scene}`);
      setState(x.scene, true);
    }),
  )
  .subscribe();

onStop(() => {
  [turnOn, turnOff].forEach(x => x.unsubscribe());
});

import { combineLatest } from 'rxjs';
import {
  concatMap,
  distinctUntilChanged,
  filter,
  map,
  startWith,
} from 'rxjs/operators';

const config = {
  presence: PresenceConfig.presenceState,
  heatingPeriod: '0_userdata.0.Heating.period',
  warmProfileWhen: 'ping.0.iobroker.mobile-phone-sonja',
  scenes: {
    off: 'scene.0.Heating.Off',
    away: 'scene.0.Heating.Away',
    normal: 'scene.0.Heating.Normal',
    warm: 'scene.0.Heating.Warm',
  },
};

const presence = new Stream<boolean>(config.presence).stream;
const heatingPeriod = new Stream<boolean>(config.heatingPeriod).stream;
const warmProfile = new Stream<boolean>(config.warmProfileWhen).stream.pipe(
  startWith(false),
);

const heating = combineLatest([warmProfile, presence, heatingPeriod])
  .pipe(
    map(([warm, present, inSeason]) => {
      if (!inSeason) {
        return config.scenes.off;
      }

      if (!present) {
        return config.scenes.away;
      }

      return warm ? config.scenes.warm : config.scenes.normal;
    }),
    distinctUntilChanged(),
    concatMap(async scene => {
      log(`Activating heating scene ${scene}`);

      try {
        await setStateAsync(scene, true);
      } catch (error) {
        log(`Could not activate heating scene ${scene}: ${error}`, 'error');
        return;
      }
    }),
  )
  .subscribe();

const offSetpoint = 4.5;

async function thermostatModes(setpointId: string) {
  const channelId = setpointId.replace(/\.SET_POINT_TEMPERATURE$/, '');
  const deviceId = channelId.replace(/\.1$/, '');
  const modeReadId = `${channelId}.SET_POINT_MODE`;
  const modeWriteId = `${channelId}.CONTROL_MODE`;
  if (!existsState(modeReadId) || !existsState(modeWriteId)) {
    return [];
  }

  const modeId = `0_userdata.0.Heating.Thermostats.${deviceId}.mode`;
  const requestId = `0_userdata.0.Heating.Thermostats.${deviceId}.mode_request`;
  const name = Device.deviceName(setpointId);
  await Promise.all([
    createStateAsync(modeId, null, false, {
      name: `${name} HVAC mode`,
      type: 'number',
      role: 'value.mode.thermostat',
      read: true,
      write: false,
    }),
    createStateAsync(requestId, null, false, {
      name: `${name} HVAC mode request`,
      type: 'number',
      role: 'level.mode.thermostat',
      read: true,
      write: true,
    }),
  ]);

  const reportedValue = {
    map: ({ state }: Pick<iobJS.ChangedStateObject, 'state'>) =>
      state.ack && typeof state.val === 'number' ? state.val : null,
  };
  const report = combineLatest([
    new Stream<number | null>(modeReadId, reportedValue).stream,
    new Stream<number | null>(setpointId, reportedValue).stream,
  ])
    .pipe(
      map(([mode, setpoint]) => {
        if (mode === 0) return 0;
        if (mode !== 1 || setpoint === null) return null;
        return setpoint === offSetpoint ? 2 : 1;
      }),
      distinctUntilChanged(),
      concatMap(async mode => {
        try {
          await setStateChangedAsync(modeId, mode, true);
        } catch (error) {
          log(`Could not publish HVAC mode for ${name}: ${error}`, 'error');
        }
      }),
    )
    .subscribe();

  const commands = new Stream<number>(
    { id: requestId, ack: false, change: 'any' },
    { pipe: stream => stream },
  ).stream
    .pipe(
      filter(mode => mode === 0 || mode === 1 || mode === 2),
      concatMap(async mode => {
        try {
          await setStateAsync(modeWriteId, mode === 0 ? 0 : 1, false);
          if (mode === 2) {
            await setStateAsync(setpointId, offSetpoint, false);
          }
        } catch (error) {
          log(`Could not set HVAC mode for ${name}: ${error}`, 'error');
        }
      }),
    )
    .subscribe();

  return [report, commands];
}

const modes = Promise.all(
  [...$('state[id=hm-rpc.*.1.SET_POINT_TEMPERATURE]')].map(async id => {
    try {
      return await thermostatModes(id);
    } catch (error) {
      log(`Could not initialize HVAC mode for ${id}: ${error}`, 'error');
      return [];
    }
  }),
);
onStop(() => {
  heating.unsubscribe();
  void modes.then(subscriptions =>
    subscriptions.flat().forEach(subscription => subscription.unsubscribe()),
  );
});

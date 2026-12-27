import { Temporal } from 'temporal-polyfill';

const config = {
  brightnessChange: 5,
  scenes: {
    kitchen: {
      off: 'scene.0.Kitchen.Lights',
      on: () => {
        const standard = [
          'scene.0.Kitchen.Lights_Dim',
          'scene.0.Kitchen.Lights_Warm_White',
          'scene.0.Kitchen.Lights_Cozy',
          'scene.0.Kitchen.Lights_Downlight',
          'scene.0.Kitchen.Lights_Downlight_+_Dining',
          'scene.0.Kitchen.Lights_Downlight_+_Kitchen',
          'scene.0.Kitchen.Lights_Bright',
        ];

        const dow = Temporal.Now.zonedDateTimeISO('Europe/Berlin').dayOfWeek;

        if (
          dow >= 1 &&
          dow <= 5 &&
          compareTime('4:00', '8:00', 'between') &&
          getState('ping.0.iobroker.mobile-phone-sonja').val === true
        ) {
          log("Kitchen: Sonja's weekday breakfast");
          standard.unshift('scene.0.Kitchen.Lights_Cozy');
        }

        return standard;
      },
    } as Remotes.CycleConfig,
  },
};

const remotes = [
  new Remotes.TradfriDimmer({
    // Kitchen TRADFRI on/off switch
    device: AdapterId.build(AdapterIds.zigbee, '588e81fffe2bacf4'),
    dim: {
      brightnessChange: config.brightnessChange,
      lights: Remotes.DimmableLights.for({
        room: 'kitchen',
        function: 'light',
      }),
    },
    cycle: config.scenes.kitchen,
  }),
  new Remotes.TradfriDimmer({
    // Dining TRADFRI on/off switch
    device: AdapterId.build(AdapterIds.zigbee, '588e81fffe2a6948'),
    dim: {
      brightnessChange: config.brightnessChange,
      lights: Remotes.DimmableLights.for({
        room: 'kitchen',
        function: 'light',
      }),
    },
    cycle: config.scenes.kitchen,
  }),
  new Remotes.TradfriDimmer({
    // Bedroom TRADFRI on/off switch
    device: AdapterId.build(AdapterIds.zigbee, '588e81fffe17a8ca'),
    dim: {
      brightnessChange: config.brightnessChange,
      lights: Remotes.DimmableLights.for({
        room: 'bedroom',
        function: 'light',
      }),
    },
    cycle: {
      off: () => {
        log('Bedroom: Triggered off');

        const inBed = 'scene.0.Lights.In_Bed';
        if (getState(inBed).val !== true) {
          log(
            'Bedroom: Turn off everything except bathroom lights (if occupied)',
          );
          return inBed;
        }

        log('Bedroom: Turn off everything');
        return 'scene.0.Lights.All_Lights_Off_Including_Smart';
      },
      on: [
        'scene.0.Bedroom.Lights_Cozy',
        'scene.0.Bedroom.Lights_Dim',
        'scene.0.Bedroom.Lights_Bright',
      ],
    },
  }),
  new Remotes.Philips({
    // Hue Remote RWL021
    device: AdapterId.build(AdapterIds.zigbee, '001788010872fbc4'),
    dim: {
      brightnessChange: config.brightnessChange,
      lights: Remotes.DimmableLights.for({
        room: 'living_room',
        function: 'light',
      }),
    },
    cycle: {
      off: 'scene.0.Living Room.Lights',
      on: () => {
        const standard = [
          'scene.0.Living Room.Lights_Cozy',
          'scene.0.Living Room.Lights_TV',
          'scene.0.Living Room.Lights_Warm_White',
          'scene.0.Living Room.Lights_Reading_Ottoman',
          'scene.0.Living Room.Lights_Reading_Armchair',
          'scene.0.Living Room.Lights_Bright',
        ];

        if (
          compareTime('23:00', '6:00', 'between') &&
          getState('scene.0.Lights.All_Lights_Off').val === true
        ) {
          log("Kitchen: Sonja's breakfast");
          standard.unshift('scene.0.Living Room.Lights_Night');
        }

        return standard;
      },
    },
  }),
  new Remotes.Shelly({
    device: 'mqtt.0.home.office.power.stat.shelly1-4',
    cycle: {
      off: 'scene.0.Office.Lights',
      on: [
        'scene.0.Office.Lights_Cozy',
        'scene.0.Office.Lights_Dim',
        'scene.0.Office.Lights_Bright',
      ],
    },
  }),
  new Remotes.Shelly({
    device: 'mqtt.0.home.utility-room.power.stat.shelly1-1',
    toggle: {
      states: ['scene.0.Utility Room.Entered'],
    },
  }),
  new Remotes.Shelly({
    device: 'mqtt.0.home.bedroom.power.stat.shelly1-2',
    cycle: {
      off: 'scene.0.Bedroom.Lights',
      on: [
        'scene.0.Bedroom.Lights_Bright',
        'scene.0.Bedroom.Lights_Dim',
        'scene.0.Bedroom.Lights_Cozy',
      ],
    },
  }),
  new Remotes.Shelly({
    device: 'mqtt.0.home.hall.power.stat.shelly1-3',
    toggle: {
      off: ['scene.0.Bathroom.Lights'],
      states: ['scene.0.Bathroom.Lights_Bright'],
    },
  }),
  new Remotes.Shelly({
    device: 'mqtt.0.home.hall.power.stat.shelly1-8',
    toggle: { states: ['scene.0.Leaving_Home'] },
  }),
  new Remotes.Shelly({
    device: 'mqtt.0.home.hall.power.stat.shelly1-7',
    toggle: {
      off: ['scene.0.Kitchen.Lights'],
      states: ['scene.0.Kitchen.Lights_Bright'],
    },
  }),
  new Remotes.Shelly({
    device: 'mqtt.0.home.kitchen.power.stat.shelly1-9',
    toggle: {
      off: ['scene.0.Kitchen.Lights'],
      states: ['scene.0.Kitchen.Lights_Bright'],
    },
  }),
  new Remotes.Shelly({
    device: 'mqtt.0.home.living-room.power.stat.shelly1-5',
    toggle: {
      off: ['scene.0.Living Room.Lights'],
      states: ['scene.0.Living Room.Lights_Bright'],
    },
  }),
  new Remotes.Shelly({
    device: 'mqtt.0.home.hall.power.stat.shelly1-6',
    toggle: {
      off: ['scene.0.Hall.Lights'],
      states: ['scene.0.Hall.Lights_Bright'],
    },
  }),
  new Remotes.Shelly({
    device: 'mqtt.0.home.kitchen.power.stat.shelly1-10',
    toggle: {
      off: ['scene.0.Living Room.Lights'],
      states: ['scene.0.Living Room.Lights_Bright'],
    },
  }),
];

const subscriptions = remotes.map(remote => remote.setUp());

onStop(() => {
  subscriptions.forEach(subscription => subscription.unsubscribe());
});

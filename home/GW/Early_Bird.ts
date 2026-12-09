import { combineLatest, EMPTY, timer, first, map, switchMap, tap } from 'rxjs';
import { Temporal } from 'temporal-polyfill';

const config = {
  heatingPeriod: '0_userdata.0.Heating.period',
  departureAt: '0_userdata.0.GW.Journey From Home.start',
  heatingStartsAt: (departure: Temporal.ZonedDateTime) =>
    departure
      .toPlainDateTime()
      .subtract({ hours: 2 })
      .toZonedDateTime(departure.timeZoneId),
  bathroomHeating: 'hm-rpc.0.000C9A499EE42F.1',
};

const formatDate = (date: Temporal.ZonedDateTime) =>
  date.toLocaleString('de', { dateStyle: 'medium', timeStyle: 'medium' });

const heatingPeriod = new Stream<boolean>(config.heatingPeriod).stream;
const departures = new Stream<string>(config.departureAt).stream;

const subscription = combineLatest([departures, heatingPeriod])
  .pipe(
    switchMap(([date, heatingPeriod]) => {
      if (!heatingPeriod) {
        return EMPTY;
      }

      if (!date) {
        Notify.mobile('No scheduled departure');

        return EMPTY;
      }

      const now = Temporal.Now.zonedDateTimeISO();
      const departure = Temporal.Instant.from(date).toZonedDateTimeISO(
        now.timeZoneId,
      );
      if (departure.hour >= 9) {
        return EMPTY;
      }

      const dueDate = config.heatingStartsAt(departure);
      const delay = dueDate.epochMilliseconds - now.epochMilliseconds;

      if (delay < 0) {
        Notify.mobile(
          `Scheduled heating for ${formatDate(
            dueDate,
          )} is in the past, skipping`,
        );

        return EMPTY;
      }

      Notify.mobile(
        `Scheduling bathroom heating for ${formatDate(
          dueDate,
        )} (departure at ${formatDate(departure)})`,
      );

      return timer(delay).pipe(
        map(_ => [departure, dueDate]),
        first(),
      );
    }),
    tap(([departure, _dueDate]) => {
      Notify.mobile(
        `Heating bathroom for departure at ${formatDate(departure)}`,
      );

      setState(`${config.bathroomHeating}.SET_POINT_TEMPERATURE`, 22);
      setState(`${config.bathroomHeating}.SET_POINT_MODE`, 0);
    }),
  )
  .subscribe();

onStop(() => {
  subscription.unsubscribe();
});

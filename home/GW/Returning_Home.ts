import { EMPTY, timer, first, map, switchMap, tap } from 'rxjs';
import { Temporal } from 'temporal-polyfill';

const config = {
  returningHomeAt: '0_userdata.0.GW.Journey To Home.end',
  presence: PresenceConfig.presenceState,
};

const formatDate = (date: Temporal.ZonedDateTime) =>
  date.toLocaleString('de', { dateStyle: 'medium', timeStyle: 'medium' });

const arrivingAtHome = new Stream<string>(config.returningHomeAt).stream;

const subscription = arrivingAtHome
  .pipe(
    switchMap(date => {
      if (!date) {
        Notify.mobile('No scheduled presence');

        return EMPTY;
      }

      const now = Temporal.Now.zonedDateTimeISO();
      const arrival = Temporal.Instant.from(date).toZonedDateTimeISO(
        now.timeZoneId,
      );
      const dueDate = arrival
        .toPlainDateTime()
        .subtract({ hours: 2 })
        .toZonedDateTime(now.timeZoneId);
      const delay = dueDate.epochMilliseconds - now.epochMilliseconds;

      if (delay < 0) {
        Notify.mobile(
          `Scheduled presence ${formatDate(dueDate)} is in the past, skipping`,
        );

        return EMPTY;
      }

      Notify.mobile(
        `Scheduling presence for ${formatDate(
          dueDate,
        )} (arrival at ${formatDate(arrival)})`,
      );

      return timer(delay).pipe(
        map(_ => [arrival, dueDate]),
        first(),
      );
    }),
    tap(([arrival, _dueDate]) => {
      Notify.mobile(
        `Pretending to be at home for arrival at ${formatDate(arrival)}`,
      );

      setState(config.presence, true);
    }),
  )
  .subscribe();

onStop(() => {
  subscription.unsubscribe();
});

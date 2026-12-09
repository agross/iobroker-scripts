import { timer, filter, map, switchMap, tap } from 'rxjs';
import { Temporal } from 'temporal-polyfill';

const config = {
  script: 'script.js.Automation.TV_Idle',
  scriptStatus: 'javascript.0.scriptEnabled.Automation.TV_Idle',
  reenableAfter: Temporal.Duration.from({ hours: 5 }),
};

const reenableTvIdle = new Stream<boolean>(config.scriptStatus).stream
  .pipe(
    filter(state => state === false),
    map(_ => Temporal.Now.instant().add(config.reenableAfter)),
    tap(on => {
      const date = on.toLocaleString('de', {
        dateStyle: 'medium',
        timeStyle: 'medium',
      });
      Notify.tv(`TV Idle turns back on at: ${date}`);
    }),
    switchMap(on =>
      timer(on.epochMilliseconds - Temporal.Now.instant().epochMilliseconds),
    ),
    tap(async _ => await startScriptAsync(config.script, true)),
  )
  .subscribe();

onStop(() => reenableTvIdle.unsubscribe());

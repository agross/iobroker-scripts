type FormatTemporalDateTime =
  | import('temporal-polyfill').Temporal.Instant
  | import('temporal-polyfill').Temporal.ZonedDateTime;

class Format {
  public static dateTime(val: Date | FormatTemporalDateTime): string {
    const options: Intl.DateTimeFormatOptions = {
      dateStyle: 'medium',
      timeStyle: 'medium',
    };

    if (Format.isTemporalDateTime(val)) {
      return val.toLocaleString('de', options);
    }

    return Intl.DateTimeFormat('de', options).format(new Date(val));
  }

  private static isTemporalDateTime(
    val: Date | FormatTemporalDateTime,
  ): val is FormatTemporalDateTime {
    return (
      val !== null && typeof val === 'object' && 'epochMilliseconds' in val
    );
  }
}

class Format {
  public static dateTime(
    val:
      | Date
      | import('temporal-polyfill').Temporal.Instant
      | import('temporal-polyfill').Temporal.ZonedDateTime,
  ): string {
    const options: Intl.DateTimeFormatOptions = {
      dateStyle: 'medium',
      timeStyle: 'medium',
    };

    if (val && typeof val === 'object' && 'epochMilliseconds' in val) {
      return val.toLocaleString('de', options);
    }

    return Intl.DateTimeFormat('de', options).format(new Date(val));
  }
}

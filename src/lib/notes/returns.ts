/** Line ends of Windows and old Macs would put every place behind them one off. */
export const withoutReturns = (text: string) => text.replace(/\r\n?/g, "\n");

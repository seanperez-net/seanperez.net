/**
 * Dates on this dashboard read in the Jetson's own time zone (EST/EDT, `date` on the Jetson),
 * not the server's: the Worker and the dev container run in UTC, and pages render there.
 */
export const TIME_ZONE = "America/New_York";

/** "Dec 2, 1:33 PM" */
export const dateTime = (unixSeconds: number) =>
  new Date(unixSeconds * 1000).toLocaleString("en-US", {
    timeZone: TIME_ZONE,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/** "1:33:05 PM" */
export const timeOfDay = (unixSeconds: number) =>
  new Date(unixSeconds * 1000).toLocaleTimeString("en-US", {
    timeZone: TIME_ZONE,
  });

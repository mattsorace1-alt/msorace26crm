import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// 9am ET (13:00 UTC during EDT) — ready before the broker starts the day.
crons.daily(
  "check for new buyer-listing matches",
  { hourUTC: 13, minuteUTC: 0 },
  internal.matching.checkForNewMatches
);

// Same slot — a listing-activity row stuck at "Awaiting Feedback" for 14+
// days gets its own follow-up task.
crons.daily(
  "check for stuck listing interest",
  { hourUTC: 13, minuteUTC: 5 },
  internal.listingActivity.checkForStuckInterest
);

export default crons;

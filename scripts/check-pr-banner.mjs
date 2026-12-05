// CI: a pull request's description must have a banner, the picture the Lobby Gazette prints with its
// story (worker/news.js, prBanner): the first image of the description, uploaded to GitHub (drag it
// into the description box). The description comes in PR_BODY; nothing of the pull request is run.
import { prBanner } from "../worker/news.js";

const banner = prBanner(process.env.PR_BODY || "");
if (banner) {
  console.log(`banner: ${banner}`);
} else {
  console.error(
    [
      "This pull request has no banner.",
      "",
      "Every pull request needs one picture at the top of its description: a screenshot (or a drawing) of the",
      "change. The game's newspaper, the Lobby Gazette, prints it with the story when the pull request is merged.",
      "",
      "How: edit the description and drag the image into the text box, so GitHub uploads it. It must be the",
      "FIRST image of the description, and uploaded to GitHub (a link to another site doesn't count).",
      "The check runs again when the description is saved.",
    ].join("\n"),
  );
  process.exit(1);
}

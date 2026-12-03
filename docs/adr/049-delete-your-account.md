# ADR 049: Delete your account

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-02      |
| **Deciders** | Yudi Ganeko     |

## Context

An account ([ADR 014](014-accounts-friends-and-private-chat.md), [ADR 015](015-accounts-in-d1.md)) holds personal data: the GitHub id, login and e-mail, a name and look, what its owner wrote about themselves, their links, their friends, their private messages, the likes they gave and got. There was no way to delete it. The LGPD (Brazil's data protection law, art. 18, VI) and the GDPR (art. 17) give a person the right to have their data deleted, and a game made for networking is where a person may want to leave.

Account numbers are given in order: a new account gets `MAX(n) + 1`. Removing the newest account's row would hand its number to the next person who logs in, and with it whatever still named that number.

## Decision

- **On your own profile**, beside "log out": **delete my account**, with a confirmation. The request carries the account's session; the room looks it up again and checks it is the account of this connection (never a number the client sends). The repository owner's account (0) can't be deleted from the game.
- **In D1** (`worker/accounts.js`, `erase`), in one batch: the row keeps only its number and its creation time, as a tombstone (`login = "-deleted-<n>"`, every other field emptied, `deleted_at` set), so the number is never given again; its sessions and the profile likes it gave and got are deleted. Lookups (`get`, `many`) never return a tombstone; the GitHub user logging in again gets a new, empty account. Its copy from before D1, left in the room's storage as a way back ([ADR 015](015-accounts-in-d1.md): `acct:<n>` and `acct-of:<login>`), is deleted first: that way back does not hold for a deleted account.
- **In the room's storage** (`worker/social.js`, `forgetAccount`): its friends list goes, and it is taken out of everyone else's (friends, requests both ways, private chats, invitations, unread counts); every private chat it was in is deleted, including one no longer on the lists; its notes and replies stay on the wall by name and text, without the account number (as a guest's). The storage is read a page at a time (the wall has no size limit).
- **Its mail** (`worker/mail.js`, `forget`): every letter it sent or got, and every mail block by it or of it, go from D1. A letter it sent leaves the other person's box too, as its private chats do.
- **Mail on its way**: once the tombstone exists no letter naming the account is written (`MailStore.add`), and its mail is forgotten again after `erase`, for a letter that landed between the two; if that second sweep fails, the room's daily archive deletes every letter and block naming a deleted account (`forgetDeleted`).
- Its open connections become guests at once, and the player is told what went.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| Delete the row | `MAX(n) + 1` would give its number to the next account. |
| A counter for numbers and delete the row | A schema change and a second source of truth; a tombstone keeps the number with the existing `MAX(n)`. |
| Delete its notes too | Notes are public posts others replied to and liked; a note can already be deleted by its writer (wall key). Without the account number nothing ties them to the account. |
| Ask by e-mail to the maintainer | Slow, needs a contact, and the game already proves who you are (the session). |

## Consequences

- Deleting is final: friends, private chats, profile and likes don't come back.
- Analytics and security events never held account numbers or IPs, so there is nothing there to delete.
- A chat message keeps its writer's account number (`n`) and a chat reaction who gave it (`a:<n>`) inside the chat history, which the room keeps for 2 hours only: they go by themselves.
- A new place that keeps something about an account must be cleaned in `forgetAccount`, `forgetMail` (or `erase`), and a test checks each part.

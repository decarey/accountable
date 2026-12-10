# Spec: Organizations

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

The table is in [tables](tables.md) (`TC1`), and the rules every form shares are in [forms](forms.md).

## Form

| ID | Field | Required | Rules |
| --- | --- | --- | --- |
| `F-ORG1` | Name | Yes | Up to 120 characters; exact duplicate (ignoring case in any alphabet, trimmed, ignoring archived) is refused |
| `F-ORG2` | Website | No | `https://` added if missing; must then be an http or https address with a host containing a dot, and no user name or password. Shown as a link only when it is http or https |
| `F-ORG3` | Industry | No | Free text with suggestions from the industries of active organizations |
| `F-ORG4` | Notes | No | Up to 5,000 characters |

## Organization page

`O1` Header: name, website link, industry, Edit and Delete, with who added it and who last changed it beneath (`AU8`). Panels: Notes; Contacts (compact table with Add contact, pre-filled with this organization); Deals (compact table with Add deal); Activity timeline of everything on its contacts and deals, without duplicates, each entry naming the contact or deal it belongs to. The compact tables keep their own search, sort and page, not the URL's.

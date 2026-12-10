# Spec: Contacts

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

The table is in [tables](tables.md) (`TC2`), and the rules every form shares are in [forms](forms.md).

## Form

| ID | Field | Required | Rules |
| --- | --- | --- | --- |
| `F-CON1` | Name | Yes | Up to 120 characters |
| `F-CON2` | Email | No | Must look like an email, without link parameters (`? & # % , ; < >`, quotes, slashes and brackets are refused; apostrophe and `+` are fine); duplicate (ignoring case, ignoring archived) refused. Empty never conflicts |
| `F-CON3` | Phone | No | Digits, spaces and `+ - ( )` only |
| `F-CON4` | Job title | No | |
| `F-CON5` | Organization | No | Searchable select. Can't be changed or cleared while the contact is the main contact on an active deal of its current organization: "This contact is the main contact on 2 deals with their current organization. Change the contact on those deals first." |
| `F-CON6` | Status | Yes, defaults to Lead | Lead, Qualified, Customer |

## Contact page

`C1` Header: name, status chip, job title, email and phone as links, organization link, Edit and Delete, with who added it and who last changed it beneath (`AU8`). Panels: Deals this contact is the main contact on; **Timeline** (below) of the activities logged on this contact.

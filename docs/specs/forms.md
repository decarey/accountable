# Spec: Forms

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

The fields of each record's dialog are in its own area file: [organizations](organizations.md), [contacts](contacts.md), [deals](deals.md) and [activities](activities.md).

`F-GEN1` One dialog per record type, used for both Add and Edit. Fields validate on blur and again on submit, with the message beside the field. The first invalid field takes focus on a failed submit. Hard checks stop the save; soft warnings say so and let you save anyway. Required fields are kept to a minimum so entering a record is quick. In every text field, control characters are refused (line breaks and tabs are allowed in notes and descriptions), and a value made only of invisible characters counts as empty.

`F-GEN2` The duplicate message links to the existing record: "A contact with this email already exists: Jo Bloggs."

## Saving a record, including the duplicate rule

```mermaid
flowchart TD
  start([User presses Save or Enter]) --> hard{"Hard checks pass?<br/>required, email, value, probability"}
  hard -- no --> msg["Show a message beside each field<br/>Focus the first invalid field"]
  hard -- yes --> soft{"Soft warning?<br/>e.g. open deal closing in the past"}
  soft -- yes --> anyway{"Save anyway?"}
  anyway -- no --> stop1([Back to the form])
  anyway -- yes --> send
  soft -- no --> send["Send to API"]
  send --> dup{"Exact duplicate?<br/>same email or org name,<br/>ignoring case and archived"}
  dup -- yes --> refuse["409 with existing_id<br/>Message links to the existing record"]
  dup -- no --> save["Save and update timestamps<br/>Toast, close dialog, refresh table"]
```

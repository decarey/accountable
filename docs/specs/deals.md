# Spec: Deals

Part of the Accountable spec. The summary of the whole product, and the index of every area, are in [`docs/spec.md`](../spec.md).

The table is in [tables](tables.md) (`TC3`), the board and a deal's life through the stages in [pipeline](pipeline.md), and the rules every form shares in [forms](forms.md).

## Form

| ID | Field | Required | Rules |
| --- | --- | --- | --- |
| `F-DEAL1` | Name | Yes | Up to 120 characters |
| `F-DEAL2` | Organization | Yes | Searchable select; "Add new" inline opens the organization dialog |
| `F-DEAL3` | Contact | No | Searchable select, limited to the chosen organization's contacts |
| `F-DEAL4` | Stage | Yes, defaults to New | Six stages |
| `F-DEAL5` | Value | Yes | Dollars and cents; not negative; at most $10,000,000,000 |
| `F-DEAL6` | Probability | No | 0 to 100; prefilled from the stage and re-filled when the stage changes unless edited by hand in this dialog. Sent only when typed in; otherwise the server applies the stage's probability |
| `F-DEAL7` | Close date | No | Date picker. **Soft warning** if an open deal's date is already in the past |

## Deal page

`DP1` Header: name, stage chip, organization and contact links, value, probability, expected revenue, close date, Late marker, Edit and Delete, with who added it and who last changed it beneath (`AU8`). A stage stepper (New to Negotiation, then Won/Lost buttons) changes the stage in one click, taking the stage's probability. The current stage is marked at full strength in both modes, never faded like a disabled control: the current step and a current Lost in the strong fill with white text, a current Won in Sea Green with Midnight text. Clicking it does nothing. Panel: **Timeline** of the activities logged on this deal, including its stage changes.

# Retailer workflows

An FSM is a finite state machine. It lists the actions a record can take from its current state.

## How to read a rule

Open [inventory/fsm.py](inventory/fsm.py) and find the transfer table.

```python
TRANSFER = {
    "PENDING": {"receive": "RECEIVED"},
    "RECEIVED": {},
    "CANCELLED": {},
}
```

A pending transfer can be received. An empty dictionary means no further actions are allowed. Receiving a transfer twice would add the same stock twice.

The transfer service first locks the record and checks the action.

```python
received = next_state(TRANSFER, stock_transfer.status, "receive")
```

If the action is invalid, the function raises a validation error before stock moves. Otherwise it returns the new status. The service validates the branches and stock, moves the units and saves the status in one database transaction.

## Where to make changes

| Section | Rules | Example |
| --- | --- | --- |
| Masters and branches | [config/fsm.py](config/fsm.py) | Activate or deactivate a record |
| Inventory | [inventory/fsm.py](inventory/fsm.py) | Receive a pending transfer or process an adjustment once |
| Purchases | [inventory/fsm.py](inventory/fsm.py) | Post a bill, pay part or all of it, reverse a payment |
| Sales | [inventory/fsm.py](inventory/fsm.py) | Complete an invoice, accept a receipt or return |
| Sales and purchase returns | [inventory/fsm.py](inventory/fsm.py) | Complete a draft and prevent later edits |
| Expenses | [expenses/fsm.py](expenses/fsm.py) | Approve, pay or cancel |
| User management | [accounts/fsm.py](accounts/fsm.py) | Reactivate an inactive account. Deleted accounts stay deleted |
| Financial years | [config/fsm.py](config/fsm.py) | Activate a year. The model deactivates the previous year in the same scope |
| Retailer settings backups | [settings/fsm.py](settings/fsm.py) | Switch between off, daily and weekly |
| Application backups | [backups/fsm.py](backups/fsm.py) | Start, finish, fail or restore a backup |

Dashboard and Reports read these records. Dashboard shortcuts use the same APIs as the section pages.

## When adding an action

1. Add the action to the allowed starting states in the relevant table.
2. Check the user's permissions, retailer, branch and plan in the existing service or view.
3. Lock the record and validate the transition before changing quantities or money.
4. Save the result and its related changes together.
5. Test a valid action, an invalid action and a repeated request. Verify stock and payment balances too.

Run the short workflow tests from the Backend directory with the project environment activated.

```sh
python manage.py test inventory.test_fsm
```

"""clonebnb shared backend library: config, DB, auth, events, outbox relay.

Every service imports from here so cross-cutting behaviour (SQLite pragmas,
JWT verification, event envelope shape, outbox publishing) is defined once.
"""

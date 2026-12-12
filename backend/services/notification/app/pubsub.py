"""In-process pub/sub that feeds the SSE streams.

Each open /stream connection subscribes an asyncio.Queue for its user. The Kafka
consumer handler runs in a worker thread (EventConsumer uses anyio.to_thread), so
it must not touch the queues directly: `publish_threadsafe` hands the work to the
event loop with call_soon_threadsafe. Only notifications created by THIS process
are pushed, which is fine with a single notification-service instance; with
several, each client would need a shared channel (e.g. its own Kafka consumer).
"""

import asyncio
import logging
from collections import defaultdict
from typing import Any

log = logging.getLogger(__name__)
QUEUE_SIZE = 100


class Broker:
    def __init__(self) -> None:
        self._subs: dict[str, set[asyncio.Queue]] = defaultdict(set)
        self._loop: asyncio.AbstractEventLoop | None = None

    def bind(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def subscribe(self, user_id: str) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=QUEUE_SIZE)
        self._subs[user_id].add(q)
        return q

    def unsubscribe(self, user_id: str, q: asyncio.Queue) -> None:
        subs = self._subs.get(user_id)
        if subs is not None:
            subs.discard(q)
            if not subs:
                del self._subs[user_id]

    def publish(self, user_id: str, data: dict[str, Any]) -> None:
        """Call on the event loop thread."""
        for q in list(self._subs.get(user_id, ())):
            try:
                q.put_nowait(data)
            except asyncio.QueueFull:  # a stuck client must not block anyone else
                log.warning("dropping notification for slow SSE client of %s", user_id)

    def publish_threadsafe(self, user_id: str, data: dict[str, Any]) -> None:
        if self._loop is None or self._loop.is_closed():
            return
        self._loop.call_soon_threadsafe(self.publish, user_id, data)

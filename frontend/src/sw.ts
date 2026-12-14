/// <reference lib="webworker" />
/** Caches the application shell only. Answers from the data API are never cached. */
import { cleanupOutdatedCaches, createHandlerBoundToURL, matchPrecache, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute, setCatchHandler } from 'workbox-routing'

declare let self: ServiceWorkerGlobalScope

cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/^\/offline\.html$/, /^\/api\//] }))

setCatchHandler(async ({ request }) => (request.destination === 'document' ? ((await matchPrecache('offline.html')) ?? Response.error()) : Response.error()))

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting()
})

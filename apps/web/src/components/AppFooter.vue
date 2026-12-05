<template>
  <footer class="mt-16 border-t border-edge">
    <div
      class="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-fg-muted sm:flex-row sm:items-center sm:justify-between"
    >
      <p class="max-w-prose">{{ $t('footer.note') }}</p>
      <ul class="flex gap-4">
        <li>
          <a class="btn-quiet" href="/docs/">{{ $t('footer.apiDocs') }}</a>
        </li>
        <li>
          <a
            class="btn-quiet"
            href="https://github.com/miguelbm79/fakestore-ddd-microservices"
            rel="noopener"
            >{{ $t('footer.source') }}</a
          >
        </li>
      </ul>
    </div>
  </footer>
</template>

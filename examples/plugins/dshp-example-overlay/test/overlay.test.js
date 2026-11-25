import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

import * as hostEntry from "../lib/index.js";

test("host and browser entries register the overlay and three common page slots", () => {
  assert.equal(hostEntry.name, "dshp-example-overlay");
  assert.equal(typeof hostEntry.apply, "function");

  let loaded;
  const source = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");
  const window = {
    __ModuleLoader__: {
      load(entry) {
        loaded = entry;
      },
    },
  };
  vm.runInNewContext(source, { window, Math });
  assert.equal(loaded.id, "dshp-example-overlay");

  const plugin = loaded.factory((mod) => {
    assert.equal(mod, "react");
    return {
      createElement: (type, props, ...children) => ({ type, props, children }),
      useEffect: () => {},
      useRef: (initial) => ({ current: initial }),
      useState: (initial) => [initial, () => {}],
    };
  });
  assert.equal(plugin.name, "dshp-example-overlay");

  const registered = [];
  plugin.apply({
    slots: {
      inject(slot, fn) {
        fn();
      },
      register(options, component) {
        registered.push({ options, component });
      },
    },
  });
  assert.deepEqual(
    registered.map((r) => [r.options.name, r.options.id, r.options.label()]),
    [
      ["shell.overlay", "dshp-example-overlay:overlay", "Overlay sample"],
      ["sidebar.footer.action", "dshp-example-overlay:footer", "Overlay sample sidebar"],
      ["settings.plugins.tab", "dshp-example-overlay:settings", "Overlay sample settings"],
      ["plugins.detail.section", "dshp-example-overlay:detail", "Overlay sample detail"],
    ],
  );
});

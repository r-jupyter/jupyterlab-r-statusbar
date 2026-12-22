import { expect, test } from '@jupyterlab/galata';
import type { IJupyterLabPageFixture } from '@jupyterlab/galata';

/**
 * The extension doesn't know which language it talks to. These tests run
 * with the Python kernel, which JupyterLab installs, and locally with any
 * other kernel that speaks the protocol, by name:
 *
 *   STATUSBAR_KERNEL=xr jlpm playwright test
 */
const KERNEL = process.env.STATUSBAR_KERNEL ?? 'python3';

/** The same steps, in each language. */
const CODE: Record<string, Record<string, string>> = {
  python3: {
    setup: [
      'import time',
      'from comm import create_comm',
      'items = {}',
      'class StatusItem:',
      '    def __init__(self, text, id, align="left"):',
      '        if id in items:',
      '            items[id].remove()',
      '        self.id = id',
      '        self.comm = create_comm(target_name="r-jupyter.statusbar",',
      '            data={"version": 1, "id": id, "text": text, "align": align})',
      '        items[id] = self',
      '    def update(self, text):',
      '        self.comm.send({"method": "update", "text": text})',
      '    def remove(self):',
      '        if self.comm is None:',
      '            return',
      '        self.comm.send({"method": "remove"})',
      '        self.comm.close()',
      '        self.comm = None',
      '        if items.get(self.id) is self:',
      '            del items[self.id]'
    ].join('\n'),
    create: 'item = StatusItem("Starting", id="sim", align="right")',
    replace: 'item = StatusItem("Again", id="sim", align="right")',
    loop: [
      'for i in range(1, 7):',
      '    time.sleep(0.5)',
      '    item.update(f"Computing: {i}")'
    ].join('\n'),
    remove: 'item.remove()'
  },
  xr: {
    setup: 'library(jupyter.statusbar)',
    create: 'item <- status_item("Starting", id = "sim", align = "right")',
    replace: 'item <- status_item("Again", id = "sim", align = "right")',
    loop: [
      'for (i in 1:6) {',
      '  Sys.sleep(0.5)',
      '  item$update(sprintf("Computing: %d", i))',
      '}'
    ].join('\n'),
    remove: 'item$remove()'
  }
};

const code = CODE[KERNEL];

/** The cells of the test notebooks, by step. */
const STEPS = ['setup', 'create', 'loop', 'remove', 'replace'] as const;
const cell = (step: (typeof STEPS)[number]) => STEPS.indexOf(step);

const items = (page: IJupyterLabPageFixture) =>
  page.locator('.jp-StatusBar-Widget .jp-r-StatusItem');

/**
 * Opens a notebook with a cell for each step, on a new kernel, and runs the
 * setup.
 */
async function openNotebook(
  page: IJupyterLabPageFixture,
  tmpPath: string,
  name: string
) {
  const notebook = {
    cells: STEPS.map(step => ({
      cell_type: 'code',
      execution_count: null,
      metadata: {},
      outputs: [],
      source: code[step]
    })),
    metadata: { kernelspec: { name: KERNEL, display_name: KERNEL } },
    nbformat: 4,
    nbformat_minor: 5
  };
  await page.contents.uploadContent(
    JSON.stringify(notebook),
    'text',
    `${tmpPath}/${name}`
  );
  await page.notebook.openByPath(`${tmpPath}/${name}`);
  await page.notebook.activate(name);
  await run(page, 'setup');
}

/** Runs a step's cell, and waits for it unless told otherwise. */
async function run(
  page: IJupyterLabPageFixture,
  step: (typeof STEPS)[number],
  wait = true
) {
  const index = cell(step);
  await page.notebook.selectCells(index);
  await page.keyboard.press('Control+Enter');
  if (wait) {
    await expect(prompt(page, index)).toHaveText(/^\[\d+\]:$/, {
      timeout: 30000
    });
  }
}

/** The input prompt of a cell of the current notebook. */
const prompt = (page: IJupyterLabPageFixture, index: number) =>
  page
    .locator('.jp-NotebookPanel:not(.lm-mod-hidden) .jp-InputPrompt')
    .nth(index);

/** Restarts the current kernel, or shuts it down, as a user would. */
async function kernel(
  page: IJupyterLabPageFixture,
  action: 'restart' | 'shutdown'
) {
  await page.evaluate(action => {
    void (window as any).jupyterapp.commands.execute(
      action === 'restart' ? 'kernelmenu:restart' : 'kernelmenu:shutdown'
    );
  }, action);
  await page
    .locator('.jp-Dialog .jp-mod-accept')
    .click({ timeout: 10000 })
    .catch(() => {
      // No dialog to confirm.
    });
}

test.use({ autoGoto: false });

test('should emit an activation console message', async ({ page }) => {
  const logs: string[] = [];
  page.on('console', message => {
    logs.push(message.text());
  });

  await page.goto();

  expect(
    logs.filter(
      s =>
        s ===
        'JupyterLab extension @r-jupyter/jupyterlab-statusbar is activated!'
    )
  ).toHaveLength(1);
});

test.describe(`items from the ${KERNEL} kernel`, () => {
  test.beforeEach(async ({ page }) => {
    await page.goto();
  });

  test('show, update while the cell runs, and go', async ({
    page,
    tmpPath
  }) => {
    await openNotebook(page, tmpPath, 'live.ipynb');
    await run(page, 'create');
    await expect(items(page)).toHaveText('Starting');
    await expect(
      page.locator('.jp-StatusBar-Right .jp-r-StatusItem')
    ).toHaveCount(1);

    // Updates show while the loop runs, not once it has finished.
    await run(page, 'loop', false);
    await expect(items(page)).toHaveText('Computing: 2');
    await expect(prompt(page, cell('loop'))).toHaveText('[*]:');
    await expect(items(page)).toHaveText('Computing: 6');

    await run(page, 'remove');
    await expect(items(page)).toHaveCount(0);
  });

  test('an item with the same id replaces it', async ({ page, tmpPath }) => {
    await openNotebook(page, tmpPath, 'replace.ipynb');
    await run(page, 'create');
    await run(page, 'replace');
    await expect(items(page)).toHaveCount(1);
    await expect(items(page)).toHaveText('Again');
  });

  test('items show while their kernel is current', async ({
    page,
    tmpPath
  }) => {
    await openNotebook(page, tmpPath, 'first.ipynb');
    await run(page, 'create');
    await expect(items(page)).toBeVisible();

    await openNotebook(page, tmpPath, 'second.ipynb');
    await expect(items(page)).toBeHidden();

    await page.notebook.activate('first.ipynb');
    await expect(items(page)).toBeVisible();
  });

  test('a console on the same kernel shows the item once', async ({
    page,
    tmpPath
  }) => {
    await openNotebook(page, tmpPath, 'console.ipynb');
    await run(page, 'create');
    await page.evaluate(() =>
      (window as any).jupyterapp.commands.execute('notebook:create-console')
    );
    await expect(page.locator('.jp-CodeConsole')).toBeVisible();

    // The console is current, on the item's kernel.
    await expect(items(page)).toHaveCount(1);
    await expect(items(page)).toBeVisible();
  });

  test('other pages show the items, also those created before they opened', async ({
    page,
    tmpPath
  }) => {
    await openNotebook(page, tmpPath, 'pages.ipynb');

    const other = await page.context().newPage();
    await other.goto(page.url());
    await other.locator('.jp-NotebookPanel').waitFor();
    const otherItems = other.locator('.jp-StatusBar-Widget .jp-r-StatusItem');

    await run(page, 'create');
    await expect(items(page)).toHaveText('Starting');
    await expect(otherItems).toHaveText('Starting');

    // A page opened after the item was created knows it only if the kernel
    // sends it again: jupyter.statusbar does when the page says it shows
    // items, through jupyterlab-frontend-capabilities. The Python example
    // doesn't.
    const late = await page.context().newPage();
    await late.goto(page.url());
    await late.locator('.jp-NotebookPanel').waitFor();
    const announces = await late.evaluate(() =>
      (window as any).jupyterapp.commands.hasCommand(
        'frontend-capabilities:register'
      )
    );
    const lateItems = late.locator('.jp-StatusBar-Widget .jp-r-StatusItem');
    if (KERNEL === 'xr' && announces) {
      await expect(lateItems).toHaveText('Starting');
      // The page that showed it already still does, on the new comm.
      await expect(items(page)).toHaveText('Starting');
      await expect(otherItems).toHaveText('Starting');
    } else {
      await late.locator('#jp-main-statusbar').getByText('Idle').waitFor();
      await expect(lateItems).toHaveCount(0);
    }

    await run(page, 'remove');
    await expect(otherItems).toHaveCount(0);
    await expect(lateItems).toHaveCount(0);
  });

  test('an item removed while its notebook is closed stays removed', async ({
    page,
    tmpPath
  }) => {
    await openNotebook(page, tmpPath, 'reopen.ipynb');
    await run(page, 'create');
    await expect(items(page)).toHaveText('Starting');

    const url = page.url();
    // The kernel keeps running, and the item with it, but the page no
    // longer hears of it.
    await page.notebook.close(true);
    await expect(items(page)).toHaveCount(0);

    // Another page removes it, on the same kernel.
    const other = await page.context().newPage();
    await other.goto(url);
    await other.locator('.jp-NotebookPanel').waitFor();
    await other.locator('#jp-main-statusbar').getByText('Idle').waitFor();
    await other.evaluate(async code => {
      const app = (window as any).jupyterapp;
      const panel = app.shell.currentWidget;
      await panel.sessionContext.session.kernel.requestExecute({ code }).done;
    }, code.remove);
    await other.close();

    await page.notebook.openByPath(`${tmpPath}/reopen.ipynb`);
    await page.notebook.activate('reopen.ipynb');
    await page.locator('#jp-main-statusbar').getByText('Idle').waitFor();
    await expect(items(page)).toHaveCount(0);
  });

  test('a kernel restart removes its items', async ({ page, tmpPath }) => {
    await openNotebook(page, tmpPath, 'restart.ipynb');
    await run(page, 'create');
    await expect(items(page)).toBeVisible();

    await kernel(page, 'restart');
    await expect(items(page)).toHaveCount(0);
  });

  test('a kernel shutdown removes its items', async ({ page, tmpPath }) => {
    await openNotebook(page, tmpPath, 'shutdown.ipynb');
    await run(page, 'create');
    await expect(items(page)).toBeVisible();

    await kernel(page, 'shutdown');
    await expect(items(page)).toHaveCount(0);
  });
});

test('an item shows its progress as a bar', async ({ page, tmpPath }) => {
  test.skip(KERNEL !== 'python3', 'sends the messages from Python');
  await page.goto();
  await openNotebook(page, tmpPath, 'progress.ipynb');
  const python = async (source: string) => {
    await page.evaluate(
      ({ index, source }) => {
        const panel = (window as any).jupyterapp.shell.currentWidget;
        panel.content.widgets[index].model.sharedModel.setSource(source);
      },
      { index: cell('loop'), source }
    );
    await page.notebook.selectCells(cell('loop'));
    await page.keyboard.press('Control+Enter');
  };
  const bar = items(page).getByRole('progressbar');

  await run(page, 'create');
  await expect(items(page)).toHaveText('Starting');
  await expect(bar).toHaveCount(0);

  await python('item.comm.send({"method": "update", "progress": None})');
  await expect(bar).toHaveClass(/jp-mod-indeterminate/);
  await python('item.comm.send({"method": "update", "progress": 0.25})');
  await expect(bar).toHaveAttribute('aria-valuenow', '25');
  await expect(bar).not.toHaveClass(/jp-mod-indeterminate/);
  await expect
    .poll(() =>
      bar.locator('div').evaluate(node => getComputedStyle(node).transform)
    )
    .toBe('matrix(0.25, 0, 0, 1, 0, 0)');
});

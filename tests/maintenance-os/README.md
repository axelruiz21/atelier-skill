# Maintenance OS 2D cell tests

These tests render all 15 station types on desktop (1960 × 1400) and phone
(412 × 915). They cover normal operation, carrying a part where applicable,
idle operation, and faults. They check the installed robot, physical dimensions
in elevation and plan, drawing scale, and label overlap and boundaries.

Visual regression snapshots cover WELD, PAINT, METRO, and DOCK during normal
operation and during a fault, on both desktop and phone.

## Run

Requires Node.js 22 or later and Chrome or Chromium. There are no npm
dependencies. Run from any directory:

```sh
node tests/maintenance-os/run.mjs
```

The command starts and stops its own local HTTP server on an available port.
External fonts and the optional 3D library are blocked so the 2D tests can run
offline with deterministic system fonts.

The browser is detected automatically. To choose one:

```sh
node tests/maintenance-os/run.mjs --browser /path/to/chrome
CHROME_PATH=/path/to/chrome node tests/maintenance-os/run.mjs
```

`CHROME_BIN` is also supported. In containers that require disabling the Chrome
sandbox, add `--no-sandbox` or set `MAINTENANCE_TEST_NO_SANDBOX=1`.

Other options:

```sh
# Run a subset
node tests/maintenance-os/run.mjs --viewport phone --station METRO

# Check a narrower phone
node tests/maintenance-os/run.mjs --viewport phone-small

# Choose a port and save a report and images
node tests/maintenance-os/run.mjs --port 8803 --report test-results/report.json --artifacts test-results/images
```

## Update visual baselines

After reviewing an intentional rendering change:

```sh
node tests/maintenance-os/run.mjs --update-baselines
```

This updates `baselines.json`. The initial committed baselines record the app before the shared-dimension changes and should be regenerated after integration. Updating a subset with `--viewport` or `--station`
preserves the other baselines. The behavioral checks still run and can still
fail when baselines are updated.

The snapshots contain labels, drawing geometry, colors, and a small image
fingerprint. Comparisons allow minor rendering differences. Review the baseline
diff before committing it. Because the tests use system fonts, install common
monospace fonts such as DejaVu Sans Mono; substantially different fonts may
require regenerating the baselines.

The GitHub Actions workflow `.github/workflows/maintenance-os-2d.yml` runs the
full suite and uploads the report and rendered images if it fails.

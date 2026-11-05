# Remote access gate (DSH plugin)

A DSH bundle that adds a **Remote access** entry to the left sidebar and a
password-protected listener in front of the Web GUI, so a phone or another
computer on the LAN or a private overlay network (Tailscale, WireGuard,
ZeroTier, …) can use DSH without ever handling DSH's own access token.

| Sign-in page on the phone | The panel on the DSH host |
| --- | --- |
| ![sign-in](docs/sign-in.png) | ![panel](docs/panel.png) |

## What it does

- **One password, one sign-in per device.** The gate serves its own sign-in
  page, verifies the password against a scrypt verifier, and mints an HttpOnly,
  SameSite=Lax cookie. Sessions are server-side records, so revoking one device
  takes effect immediately.
- **7 idle days by default, sliding.** Every visit restarts the clock; a device
  that has not been seen for the configured lifetime must enter the password
  again. The lifetime is editable in the panel (1–365 days).
- **DSH stays protected.** The gate binds its own port (default `8090`) and
  forwards only verified requests to DSH's loopback listener. It injects a DSH
  browser cookie it mints itself through DSH's launch-token exchange, so DSH's
  own token never leaves the host and the remote device cannot bypass the gate.
- **Full application, not a reduced view.** HTML, the client module bundles,
  `/api`, uploads, and streaming responses are all proxied, so the phone gets
  the complete GUI.
- **Panel controls.** Addresses to open (one per reachable interface), set or
  change the password, tune the lifetime, and list or revoke verified devices.

Verified devices do not appear in DSH's session list; they are gate sessions
only. Changing the password signs every device out.

## Install

The bundle is already installed in the `web` profile as a linked workspace
package, so editing files here takes effect on the next Host start (the client
half also needs a page reload). For a different profile:

```
dsh plugin --profile <name> add /path/to/dsh-remote-gate
```

or install it through **Plugins → Add plugin → local directory** in the GUI.

## Configure

The row lives in the bundle patch; override it in the profile's
`cordis.patch.yml` (a matching `- id: remote-gate` row replaces the whole
`config`):

```yaml
- id: remote-gate
  config:
    bindHost: '0.0.0.0'   # 0.0.0.0 = LAN + overlay interfaces; or one concrete IP
    bindPort: 8090         # the gate's own port, separate from DSH's listener
    idleDays: 7            # sign in again after this many idle days
    enabled: true
    # tls: { certFile: /path/cert.pem, keyFile: /path/key.pem }  # optional HTTPS
```

Then restart DSH. The panel shows every URL the gate is reachable at, for
example `http://192.168.1.20:8090/` and `http://100.66.1.1:8090/`.

## Use

1. Open **Remote access** in the sidebar and set a password (8+ characters).
2. Open one of the listed addresses on the phone or the other computer.
3. Enter the password. The device stays verified for the configured lifetime
   of idle time, and **Sign out** in the panel revokes it immediately.

## Security notes

- The password is stored only as a scrypt verifier, in the credentials record
  `dsh-remote-gate/settings` (`ctx.credentials`), never in a plugin-written file
  and never in configuration.
- Gate sessions live in memory and disappear when DSH restarts; devices verify
  again after a restart.
- Attempts are rate-limited per client address (8 failures per 10 minutes,
  then a 10-minute lockout).
- DSH's own listener keeps its loopback/Host fence. The gate presents DSH's
  listener authority when forwarding, so DSH sees a normal local request.
- Plain HTTP is used by default so a phone can connect without certificates;
  anyone who can read that traffic can read the password. Put the gate behind
  TLS (the `tls` option or a private-network tunnel) when that matters.
- The gate's management API (`/_remote-gate/api`) is fenced by DSH's own
  browser authentication: only an already-authenticated DSH page can read or
  change the gate.

## Layout

| File | Role |
| --- | --- |
| `gate.js` | Plain `node:http` gate: sign-in page, sessions, lockout, reverse proxy, WebSocket upgrade passthrough |
| `index.js` | Host half: creates the gate, reads/writes its credential record, exposes `/_remote-gate/api` |
| `client.js` | Browser half: the sidebar entry, its icon, and the panel page |
| `cordis.patch.yml` | The bundle's Host row and defaults |
| `locale/{en,zh}.json` | Plugin Manager title and description |
| `tests/gate.test.js` | Behaviour tests for sign-in, cookies, idle expiry, lockout, and proxying |

## Tests

```
node --test tests/gate.test.js
```

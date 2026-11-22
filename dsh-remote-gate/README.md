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
  forwards only verified requests to DSH's loopback listener. It asks the Host's
  authentication provider for this process's signed entry URL over
  `webserver/entry-url`, redeems that URL for a DSH browser cookie, and attaches
  the cookie to every forwarded request — so DSH's own token never leaves the
  host and the remote device cannot bypass the gate.
- **Full application, not a reduced view.** HTML, the client module bundles,
  `/api`, uploads, and streaming responses are all proxied, so the phone gets
  the complete GUI.
- **Panel controls.** Addresses to open (one per reachable interface), set or
  change the password, tune the lifetime, move the listening port, and list or
  revoke verified devices.

Changing the port in the panel rebinds the listener immediately — no restart —
and keeps verified devices signed in, because the gate cookie is scoped to the
host rather than the port. A port that cannot be bound leaves the gate on the
previous one and reports the failure instead of going offline, and a refused
port is never written to the settings record.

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

The Host half targets DSH's WebServer route admission and `webserver/entry-url`
contract (0.2.2-rc.2 and newer). The `connection.requestRejection` and
`connection.authenticatedUrl` APIs older releases used were removed, so an older
Host cannot load this bundle's forwarding path.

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
    enabled: true          # bindPort and idleDays are defaults: once changed in
                           # the panel, the stored value wins on the next start
    # Addresses a tunnel or port forward exposes this host on. They are on no
    # local interface, so the gate cannot discover them on its own:
    # extraUrls:
    #   - http://100.66.1.1:8090/       # e.g. Node Xiaobao / UURemote
    #   - http://100.125.129.54:8090/   # e.g. this host's Tailscale address
    # tls: { certFile: /path/cert.pem, keyFile: /path/key.pem }  # optional HTTPS
```

An `extraUrls` entry appears in the panel like any other address and is probed
the same way, so a tunnel address that stops answering is reported instead of
silently offered. Write it without a port (`http://100.66.1.1/`) when it should
follow whatever port the gate listens on, or with one (`http://100.66.1.1:8090/`)
to pin it. Declaring the full row in the profile's `cordis.patch.yml`
overrides the bundle's defaults, so repeat `bindHost`/`bindPort`/`idleDays`
there.

Then restart DSH. The panel lists every URL this host answers on, measured at
startup — never a guessed address:

| Address | Use it when |
| --- | --- |
| `http://<LAN IP>:8090/` | the phone is on the same Wi-Fi/LAN |
| `http://<tailnet IP>:8090/` | the phone is remote over Tailscale and this host's Tailscale is **running** |
| `http://<tunnel IP>:8090/` | the phone reaches this host through a private-network tool; declare it in `extraUrls` |
| `http://127.0.0.1:8090/` | only this computer (a phone opening it reaches itself) |

Take the addresses from the panel or from the startup log, not from this page:
they depend on this machine. `tailscale ip -4` prints the tailnet address when
Tailscale is up, and `ipconfig getifaddr en0` the LAN one on macOS.

A tailnet *subnet router* is a different thing from this host: opening
`http://<router IP>:8090/` asks the router itself, not this gate. Through a
subnet router, use this host's LAN address instead.

Never open DSH's own port (`3080`) through the tunnel: DSH refuses a Host it
does not trust with `403`, which looks like a broken page rather than a refusal.
The gate exists to present DSH's own authority; use the gate's port instead.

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
- The gate's management API (`/_remote-gate/api`) is registered under
  WebServer's `required` route policy, so DSH's browser-authentication provider
  admits it: only an already-authenticated DSH page can read or change the gate.

## Layout

| File | Role |
| --- | --- |
| `gate.js` | Plain `node:http` gate: sign-in page, sessions, lockout, reverse proxy, WebSocket upgrade passthrough |
| `index.js` | Host half: creates the gate, reads/writes its credential record, exposes `/_remote-gate/api` |
| `client.js` | Browser half: the sidebar entry, its icon, and the panel page |
| `cordis.patch.yml` | The bundle's Host row and defaults |
| `locale/{en,zh}.json` | Plugin Manager title and description |
| `tests/gate.test.js` | Behaviour tests for sign-in, cookies, idle expiry, lockout, and proxying |
| `tests/plugin.test.js` | Host wiring: panel route admission and cookie minting through `webserver/entry-url` |

## Tests

```
node --test tests/*.test.js
```

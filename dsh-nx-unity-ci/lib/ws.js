/**
 * A tiny RFC 6455 server for the build log stream.
 *
 * The page needs push logs, not polling. Using the upgrade route that DSH's
 * web server exposes keeps the socket on the same origin and behind the same
 * browser authentication as the rest of the API. Only text frames, ping/pong
 * and close are supported, which is all the log panel needs.
 */

import { createHash } from 'node:crypto'

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const MAX_FRAME = 256 * 1024
const HEARTBEAT_MS = 25_000

function acceptKey(key) {
  return createHash('sha1').update(key + GUID).digest('base64')
}

/** Encode one unmasked server frame. */
function frame(text, opcode = 0x1) {
  const data = Buffer.isBuffer(text) ? text : Buffer.from(text, 'utf8')
  const length = data.length
  let header
  if (length < 126) {
    header = Buffer.alloc(2)
    header[1] = length
  } else if (length < 65_536) {
    header = Buffer.alloc(4)
    header[1] = 126
    header.writeUInt16BE(length, 2)
  } else {
    header = Buffer.alloc(10)
    header[1] = 127
    header.writeBigUInt64BE(BigInt(length), 2)
  }
  header[0] = 0x80 | opcode
  return Buffer.concat([header, data])
}

class SocketClient {
  constructor(hub, socket) {
    this.hub = hub
    this.socket = socket
    this.buffer = Buffer.alloc(0)
    this.alive = true
    this.closed = false
    this.subscriptions = new Set()
    socket.on('data', chunk => this.onData(chunk))
    socket.on('error', () => this.destroy())
    socket.on('close', () => this.destroy())
  }

  send(payload) {
    if (this.closed) return
    try {
      this.socket.write(frame(typeof payload === 'string' ? payload : JSON.stringify(payload)))
    } catch {
      this.destroy()
    }
  }

  sendRaw(buffer) {
    if (this.closed) return
    try {
      this.socket.write(buffer)
    } catch {
      this.destroy()
    }
  }

  onData(chunk) {
    this.alive = true
    this.buffer = Buffer.concat([this.buffer, chunk])
    while (this.buffer.length >= 2) {
      const first = this.buffer[0]
      const second = this.buffer[1]
      const fin = (first & 0x80) !== 0
      const opcode = first & 0x0f
      const masked = (second & 0x80) !== 0
      let length = second & 0x7f
      let offset = 2
      if (length === 126) {
        if (this.buffer.length < 4) return
        length = this.buffer.readUInt16BE(2)
        offset = 4
      } else if (length === 127) {
        if (this.buffer.length < 10) return
        const wide = this.buffer.readBigUInt64BE(2)
        if (wide > BigInt(MAX_FRAME)) return this.close(1009, 'frame too large')
        length = Number(wide)
        offset = 10
      }
      if (length > MAX_FRAME) return this.close(1009, 'frame too large')
      let mask
      if (masked) {
        if (this.buffer.length < offset + 4) return
        mask = this.buffer.subarray(offset, offset + 4)
        offset += 4
      }
      if (this.buffer.length < offset + length) return
      const payload = Buffer.from(this.buffer.subarray(offset, offset + length))
      this.buffer = this.buffer.subarray(offset + length)
      if (masked && mask !== undefined) {
        for (let index = 0; index < payload.length; index += 1) payload[index] ^= mask[index % 4]
      }
      if (!fin) return this.close(1003, 'fragmentation is not supported')

      if (opcode === 0x8) {
        this.close(1000, '')
        return
      }
      if (opcode === 0x9) {
        this.sendRaw(frame(payload.toString('utf8'), 0xa))
        continue
      }
      if (opcode === 0xa) continue
      if (opcode !== 0x1) continue
      let parsed
      try {
        parsed = JSON.parse(payload.toString('utf8'))
      } catch {
        continue
      }
      this.hub.onMessage?.(this, parsed)
    }
  }

  close(code = 1000, reason = '') {
    if (this.closed) return
    const body = Buffer.alloc(2)
    body.writeUInt16BE(code, 0)
    const payload = Buffer.concat([body, Buffer.from(reason, 'utf8')])
    this.sendRaw(frame(payload, 0x8))
    this.socket.end()
    this.destroy()
  }

  destroy() {
    if (this.closed) return
    this.closed = true
    this.hub.clients.delete(this)
    try {
      this.socket.destroy()
    } catch {}
  }
}

/** A hub of WebSocket clients attached to one upgrade path. */
export class WebSocketHub {
  /**
   * @param {{ onMessage?: (client: object, message: unknown) => void, logger?: object }} [options] - message hook.
   */
  constructor(options = {}) {
    this.clients = new Set()
    this.onMessage = options.onMessage
    this.logger = options.logger
    this.timer = setInterval(() => this.heartbeat(), HEARTBEAT_MS)
    this.timer.unref?.()
  }

  get size() {
    return this.clients.size
  }

  /**
   * Complete the WebSocket handshake and register the socket.
   * @param {import('node:http').IncomingMessage} req - upgrade request.
   * @param {import('node:stream').Duplex} socket - raw socket.
   * @param {Buffer} head - bytes already read after the headers.
   * @returns {boolean} whether the handshake was accepted.
   */
  handleUpgrade(req, socket, head) {
    const key = req.headers['sec-websocket-key']
    if (typeof key !== 'string' || key === '' || req.headers.upgrade?.toLowerCase() !== 'websocket') {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return false
    }
    socket.write([
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${acceptKey(key)}`,
      '',
      '',
    ].join('\r\n'))
    const client = new SocketClient(this, socket)
    this.clients.add(client)
    if (head !== undefined && head.length > 0) client.onData(head)
    this.send(client, { type: 'hello', now: Date.now() })
    return true
  }

  /** Send one JSON message to one client. */
  send(client, message) {
    if (client.closed) return
    client.send(message)
  }

  /** Send one JSON message to every connected client. */
  broadcast(message) {
    if (this.clients.size === 0) return
    const text = JSON.stringify(message)
    for (const client of this.clients) client.send(text)
  }

  /** Send a message only to clients subscribed to a build. */
  broadcastToSubscribers(buildId, message) {
    if (this.clients.size === 0) return
    const text = JSON.stringify(message)
    for (const client of this.clients) {
      if (client.subscriptions.has(buildId)) client.send(text)
    }
  }

  heartbeat() {
    for (const client of this.clients) {
      if (!client.alive) {
        client.destroy()
        continue
      }
      client.alive = false
      client.sendRaw(frame('', 0x9))
    }
  }

  closeAll() {
    clearInterval(this.timer)
    for (const client of [...this.clients]) client.close(1001, 'server closing')
    this.clients.clear()
  }
}

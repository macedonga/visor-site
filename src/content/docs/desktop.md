# Visor on a computer

[Visor for your computer](https://visor.macedonga.com/desktop/) links to Visor on the phone and brings the glasses to
Windows, macOS and Linux. It serves them to programs on the same computer: the camera live as a stream, JSON-RPC,
events and MCP. It listens on `127.0.0.1` alone, and every request needs its token.

## Turning it on

In Visor on the computer, open **API** and turn on **Local server**. The page shows:

- the **Address**, `http://127.0.0.1:7335` unless you chose another port;
- the **Token**, `vsr_` and 40 hex digits. **Replace** makes a new one, and the old one stops working at once;
- the MCP configuration to paste into an agent, and a script that calls Visor;
- the latest calls, and whether each one worked.

Send the token as `Authorization: Bearer <token>`. A program that cannot set a header, such as a video player or a
browser's `EventSource`, can put it in the address as `?token=<token>`, on GET requests only.

Visor answers only requests made to the computer's own names: a `Host` other than `127.0.0.1:<port>`,
`localhost:<port>` or `[::1]:<port>` gets 403. A web page cannot reach it under another name.

## Addresses

| Request | What it serves |
|---|---|
| `GET /` | Visor's version, and the methods and topics there are now |
| `POST /rpc` | JSON-RPC 2.0 |
| `GET /events` | Events as server-sent events. `?topics=a,b` picks them |
| `POST /mcp` | MCP over Streamable HTTP: each method is a tool |
| `GET /live.ts` | The camera live, an MPEG transport stream |

With **Local server** off, Visor listens only while the camera is live, and serves only `/live.ts`.

## Methods

The phone gives a linked computer the scopes `state`, `pairs`, `camera`, `settings` and `assistant`. Programs here get
the methods of the first four, as described in [JSON-RPC](json-rpc.md): `glasses.status`, `camera.*`, `settings.*`
and the rest. `assistant.*` stays between Visor and the assistant. When the phone is away, a call fails with
`not_connected` and the reason `phone`. A program cannot turn Visor on while the person has it
[off](connection.md#when-visor-is-off) on the phone.

The computer answers five methods of its own:

| Method | Params | Result |
|---|---|---|
| `desktop.status` | none | `version`; `phone`, with `name` and `connected`; `glasses`, as `glasses.status` gives it; `live`; `importing` while an import runs; `new`, how many are not on this computer yet; `folder`, where imports go |
| `desktop.library` | `new`: only what is not on this computer yet. `limit`: 200 when left out | `total`, and `items`, newest first: `key`, `type`, `time`, `name`, `size`, `on_phone`, and `file` once it is on this computer |
| `desktop.import` | `keys` from `desktop.library`. Everything new when left out | `queued`: how many |
| `desktop.live.start` | `quality`: `low`, `medium`, `high` or `full_hd`. `frameRate`: 2, 7, 15, 24 or 30. `audio`: with the glasses' microphones | `url`: the stream's address |
| `desktop.live.stop` | none | `{}` |

Missing params take the choices on the Live page. The glasses' capture light is on while the camera is live.

```sh
curl http://127.0.0.1:7335/rpc \
  -H "Authorization: Bearer $VISOR_TOKEN" -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"desktop.library","params":{"new":true}}'
```

## Events

`GET /events` sends every topic there is, or the ones `?topics=` names, each as `event: <topic>` and
`data: <JSON>`. A `beat` comes every 15 seconds, so a dead connection shows.

| Topic | When, and what |
|---|---|
| `desktop.phone` | At once, and each time the phone comes or goes: `connected` |
| `desktop.imported` | A photo or video is in the import folder: `key`, `type`, `file` |
| `desktop.live` | The camera live changes: its state, as in `desktop.status` |
| The kit's topics | As on the phone, while it is connected. Topics that need params are left out |

## MCP

`/mcp` takes the same token. The API page shows the configuration, ready to copy:

```json
{
  "mcpServers": {
    "visor": {
      "type": "http",
      "url": "http://127.0.0.1:7335/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

With Claude Code:

```
claude mcp add --transport http visor http://127.0.0.1:7335/mcp --header "Authorization: Bearer <token>"
```

Tools are named with `_` for `.`: `desktop_status`, `desktop_import`, `glasses_status`, and so on. Only the methods
there are now are listed: with the phone away, the five `desktop_` tools. Streams are not tools; use `/events`.

## The camera stream

`/live.ts` serves the camera while it is live, whether **Local server** is on or not: it is the address the Live page
shows. The video is H.264 or HEVC, as the glasses send it, with AAC sound when **Microphones** is on. Any player that
opens an address plays it:

```
http://127.0.0.1:7335/live.ts?token=<token>
```

While the camera is not live, it answers 503 with `Retry-After: 2`. The stream and the API share the token: **New
address** on the Live page replaces it for both.

On Windows, the Live page's **Webcam** switch adds a camera named Visor that other programs list, such as a video
call. It is a DirectShow camera for your Windows account: 64-bit programs that list DirectShow cameras show it, and
the Cameras page in Windows' Settings does not. It has the picture, not the sound, and shows black while the camera is
not live. Opening it does not start the glasses' camera. When Windows does not take the camera, the row says
**Unavailable**.

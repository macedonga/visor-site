This page covers svc15, the assistant service the glasses use for "Hey Meta". It shows who answers a turn, how the phone registers as the assistant, and how an answer reaches the glasses. Event ids are on [Assistant-events](Assistant-events). Voice, language, follow-up and photo details have their own pages: [Assistant-voice-and-languages](Assistant-voice-and-languages) and [Assistant-follow-ups-and-photos](Assistant-follow-ups-and-photos).

## Roles

The glasses recognize the wake word and the first question on their own speech model. They send the result to the phone as ev57, with the transcript and their own understanding of the request.

The glasses expect a server behind svc15. The phone plays that server. It registers as the assistant, answers each ev57, and returns the reply as audio or as text for the glasses to speak. Meta's servers take no part in a turn.

The phone hears the microphone only when the glasses leave a question to the server. That happens for follow-ups after an answer, and for Live AI. See [Assistant-follow-ups-and-photos](Assistant-follow-ups-and-photos).

## Channels

Two channels on svc15 carry a registered link:

| Channel | Registered with | Answered with | Carries |
|---|---|---|---|
| m0 (message) | type 1000 | type 1001 | NetEvents at type 1010, two events at tagged type 0, envelope acks at type 9001 |
| s0 (stream) | type 5000 | type 5001 | Opus audio: header at type 5002, first message at type 5003, bare continuations, end at type 6000 |

The glasses use their own channel ids for the streams they open. They wrap what they send in type 9000 envelopes. Some firmware, such as `13440460044101290` on Ray-Ban Meta Optics, sends types 1010 and 1023 bare instead, with no envelope and no seq to ack. A phone reads a bare 1010 or 1023 the same way as the inner message of an envelope.

## Bring-up

The phone runs bring-up once the link is ready. It runs again after the glasses close the assistant channels, and when the assistant moves onto a Wi-Fi session.

1. Open m0 and send the registration at type 1000, tagged with service 15. The body is field 1 (session string, "<epoch ms>-<uuid>"), field 2 (client uuid), field 3 ("<client>-m0") and field 4 (varint 2). Wait for type 1001.
2. Open s0 and send the same registration at type 5000 with "<client>-s0" in field 3. Wait for type 5001.
3. Declare seven companion resources on m0, in this order. Type 11 carries "<epoch ms>-<uuid>" in field 1; an iPhone sends type 10 instead, see [With-an-iPhone](With-an-iPhone#svc15). Types 1031 and 1038 carry a uuid in field 1. Type 1016 is empty. Type 1029 is the string "1". Types 1039 and 1032 carry a uuid in field 1.
4. Announce a session on m0 with four NetEvents: ev265 (open), ev263 with field 4 = 1, ev263 with field 4 = 2, ev262 (close).
5. The glasses now route "Hey Meta" to the phone.

Without the resources or with them out of order, the glasses decide that no assistant is behind the client. Without the session announcement they never hand over a transcript.

Field 4 of the registration is 2 in every registration. The meaning of that field is unknown.

The glasses' type 1001 answer to the m0 registration names their svc15 protocol version. Over 4 bytes, it is InitChannelResponse `{1 protocolVersion, 2 lifecycleId, 3 connectionId, 4 channelId, 5 warpEnabled}`. Otherwise it is a bare little-endian int. Meta Ray-Ban Display reports 5. The version decides how long messages travel. See [Long messages](#long-messages).

## Long messages

Service 15 has its own way to send a message in pieces: type 1002 SEGMENTED_MESSAGE_HEADER and type 1003 SEGMENTED_MESSAGE_BUFFER.

| Message | Fields |
|---|---|
| 1002 header | 1 the inner type, such as 1010, 2 total size, 3 message id |
| 1003 buffer | 1 bytes, 2 message id, 3 end of message |

The receiver appends the buffers of one message id and, at the end of message, hands the whole to the handler of the inner type. A gap of more than 5 s drops the message.

- The glasses send a large ev57 this way, for example 4431 bytes in 1024-byte pieces after a question with a photo. The header can come inside a 9000 envelope while the buffers come bare.
- The phone sends a NetEvent whole only when it is 1024 bytes or less, or when the glasses report protocol version 0. Anything longer goes as a 1002 header and 1003 pieces of 1024 bytes. A VARM holds the answer twice, so two or three sentences in some languages pass 1 KB.

## Continuous responder

The phone reads svc15 messages on the link's reader at all times, whether or not a turn is in progress.

- Every envelope (type 9000, fields 1 seq, 2 inner type, 3 payload) gets an ack (type 9001, field 1 seq) when it has a seq. Unacked, the glasses resend the same envelope for minutes.
- An inner type 1010 carries a NetEvent. For ev289 the phone confirms the interaction with ev71, once per interaction id. The glasses wait for that confirmation before they hand over a transcript.
- ev339 (interaction state) is echoed as ev333 with the same integer fields, sorted by field number.
- ev57 starts an answer. See the next section.
- An inner type 1023 (START_INTERACTION) names a use case in field 5. Use case 0 is a plain turn, 3 is Live AI, 7 is a session turn and 10 is a notification the glasses read out. Field 3 is how the turn started, as in ev57 field 11. In a session turn, field 1 is the id of the session and field 18.40 is the id of its first turn. The microphone stream carries the session id. The ev57 and the answer carry the id of the turn.
- An inner type 1002 or 1003 is a piece of a long message. See [Long messages](#long-messages).
- The glasses' type 5002 names the stream id they allocated for an interaction (field 1), with the interaction id in field 2. The phone keeps one id per interaction and falls back to the latest one.
- Type 5003, or a type 0 message with no tag, on s0 is microphone audio from the glasses. Type 6000 on s0 ends it.
- Type 5005 reports how much of an answer the glasses decoded. See [The 5005 diagnostic](#the-5005-diagnostic).

## One "Hey Meta" turn

The diagram shows one question the glasses recognize and the phone answers with a spoken reply.

```mermaid
sequenceDiagram
    participant Glasses
    participant Phone
    Glasses->>Phone: type 5002 header and microphone audio on s0
    Glasses->>Phone: 9000 envelope with ev339 state
    Phone->>Glasses: 9001 ack and ev333 mirror
    Glasses->>Phone: 9000 envelope with ev57 question
    Phone->>Glasses: 9001 ack
    Phone->>Phone: make the answer
    loop while the answer is being made
        Phone->>Glasses: ev392 AwaitingResponse
    end
    Phone->>Glasses: ev71, ev52 and ev342 on m0
    Phone->>Glasses: ev388 on m0
    Phone->>Glasses: type 5002 header on s0
    Phone->>Glasses: type 5003 with two Opus packets
    Phone->>Glasses: ev53 VARM at type 1010
    Phone->>Glasses: bare Opus messages, one every 40 ms
    Glasses->>Phone: ev339 state, mirrored as ev333
    Phone->>Glasses: type 6000 on s0, stream end
    Phone->>Glasses: ev389 and ev392 on m0
    Phone->>Glasses: ev60, the turn is complete
    Glasses->>Phone: type 5005 decoded bytes and milliseconds
```

Each step in order:

1. The glasses open their microphone stream for the turn. The stream header is type 5002, with the glasses' interaction id in field 2.
2. The glasses send their state as ev339. The phone acks the envelope and mirrors the state as ev333 at once.
3. The glasses send ev57 in a 9000 envelope. The phone acks it. A request that arrives before both channels are registered is dropped. The glasses send it again once they are. While the microphone is still open, the glasses can send an early ev57 with a guess at the words, then another for the same interaction with the final words once the microphone stream ends. Answer the newest one after the stream ends. In a session turn (use case 7) the glasses can keep the microphone open for a follow-up, so answer that ev57 at once instead of waiting for the end.
4. The phone reads the transcript, the intent and the slots, and decides what to answer. A turn that the glasses fulfill themselves, or a wake word with nothing after it, gets no answer. See the ev57 table below.
5. While the answer is being made, the phone sends ev392 with `AwaitingResponse` and a counter, so the glasses keep waiting.
6. The preamble comes first: ev71, then ev52 and ev342 at tagged type 0.
7. ev388 marks the start of the speech. The stream header goes to s0 with the glasses' stream id in field 1.
8. The first audio message carries two Opus packets. The VARM (ev53) follows on m0 at type 1010.
9. The remaining audio goes out as bare DataX messages at real-time pace. The glasses' state change lands here, and the phone mirrors it from the reader.
10. Type 6000 ends the stream. ev389 and ev392 close the delivery.
11. ev60 ends the turn. See [Ending a turn](#ending-a-turn).
12. The glasses report what they decoded in type 5005.

### The ev57 request

The glasses send ev57 as a fulfillment request with the fields below.

| Field | Content |
|---|---|
| 1 | interaction id, string |
| 11 | invocation method: 1 the wake word, 3 the reply to an answer that asked something, 5 a question after any other answer |
| 30 | the glasses' `simplify_mwa_message_forwarding` value. See [The answer order](#the-answer-order) |
| 54 | Meta Ray-Ban Display only: the tools the glasses offer for this turn |
| 2.1.1 | transcription of the question |
| 2.4 | visual context: 2.4.1 the text the glasses read in the photo, 2.4.3 image uuid, 2.4.4 inline image, 2.4.8 capture handle, 2.4.10 requiresOcr, 2.4.16 second inline image, 2.4.20 image needed. See [Text in the photo](Assistant-follow-ups-and-photos#text-in-the-photo) |
| 2.5 | image capture confirmed |
| 7, 8 | stream id as an integer, and as a string. The string applies when no type 5002 gave one |
| 23 | intent, such as IN:REPLY_MESSAGE |
| 26 | slots: a map from slot name to a list of {1 name, 4 text, 5 start, 6 end} |
| 55.1 | on-device intent |
| 55.8 | multimodal invocation confirmed |
| 24 | domain |
| 28 | utterance |

Routing on the intent:

- IN:START_LIVE_AI: the glasses start Live AI themselves. No answer.
- IN:WAKE_WORD: the glasses close the turn at once. No answer.
- IN:REPLY_MESSAGE and the cancel intents: a reply-message flow. This page does not cover it.
- Anything else: the phone answers.

Some questions, such as "what time is it", the glasses answer themselves. Their ev57 then says so, and the phone does not answer.

## The answer

The phone fills a fixed template VARM rather than encoding the struct from scratch. Re-encoding changes integer widths, and the glasses reject the result.

| VARM field | Meaning | Phone |
|---|---|---|
| 1.2.1 | transcript echo | filled in, or the answer text when the transcript is empty |
| 1.3[0].2.1 | answer text | filled in |
| 6 | streamingBackTts | true in the template, false for the glasses' own voice |
| 8 | interaction id | filled in |
| 13 | speakRequestVoiceId | filled in for the glasses' own voice |
| 14 | isUsingPartialResponseStreaming | false for the glasses' own voice |
| 7 | speakRequestText | not set. It has no effect on the glasses' own voice |
| 16, 21, 24, 26, 27 | product domain, intent, expected template, fulfillment type, model name | kept from the template |

The intent in ev342 is the fixed string IN:GET_WEATHER. The glasses accept it. Whether they use it for anything is unknown.

### Streamed audio

The phone streams the answer as Opus audio on s0. The stream header asks for audio encoding 1, which the glasses map to `audio/opus-demo`.

The packets are 48 kHz mono Opus, 20 ms each. Each message holds two packets, and each packet is prefixed with its length as a little-endian u32. The phone sends one message every 40 ms, so the stream runs in real time.

The phone can open the stream while its model still writes the answer. The VARM then goes out with the words there are, and ev60 carries the whole answer at the end. While the next words are not ready, the phone sends silent packets, so that the stream does not run dry.

Unconfirmed: whether the glasses take a VARM with only the start of the answer, on every firmware.

### Glasses' own voice

The phone can send a non-streaming answer and let the glasses speak the text. The phone sends the VARM with fields 6 and 14 false and no audio stream. Right after it the phone sends ev60 (MwaVoiceInteractionComplete) with the text:

- field 1: interaction id
- field 2: status 1000, which is success
- field 3: empty string
- field 4: fulfillment result, with field 1 the text, field 2 fulfillment type 1 (server), and fields 3, 4, 7 and 8 false. Field 8 is streamingBackTts.

The glasses then speak the text in the voice named by `assistant_voice_id`. The phone sends ev392 after it.

## Ending a turn

Every turn ends with ev60, streamed answers too. Without it the glasses stay in RESPONDING with the microphone on until the hinge closes, and the next question goes nowhere. After ev60 the glasses log "remote interaction complete".

| ev60 fulfillment result field | Meaning |
|---|---|
| 1 | The answer text |
| 2 | Fulfillment type, 1 server |
| 3 | requiresAnswer. The glasses open the next turn by themselves, without the wake word |
| 7, 8 | The answer was already played from the stream. Both false when the glasses speak the text |
| 11 | shouldSmartFollowUp. The glasses may listen for another question. Visor sends false when `assistant_follow_up_enabled` is off |
| 12, 13 | interactionResult and interactionError: how the turn went. Left out, it counts as 12, success |
| 27 | onDeviceUxMessage: a card for Meta Ray-Ban Display to draw |

With field 3 or 11 set, the glasses open the next turn themselves. Its StartInteraction field 3 and its ev57 field 11 are 3 after an answer that asked something and 5 after any other.

Session turns and Live AI end the whole session with ev60. The phone does not send one after an answer there. When the wearer asks to stop Live AI, it does: see [Live AI](Assistant-follow-ups-and-photos#live-ai).

An answer that is cut off gets no ev60 either. When the glasses close the turn, or a new question comes while the answer plays, the phone stops the audio and sends only the stream end, type 6000. A stream left without its end holds the next one.

## The answer order

The glasses report `assistant_on_sn.simplify_mwa_message_forwarding` in ev57 field 30. It is false in the firmware and true in Meta's server config, so glasses that never synced MobileConfig with Meta run with it off. See [MobileConfig](MobileConfig).

Firmware from 2024 does not send field 30. In one log (#288) its glasses stopped the sound about 0.2 s after it started, which is what "false" does. Visor treats a missing field as false, except from release 131 on, which no longer has the flag. With the "false" order the same glasses spoke whole answers from the phone's audio.

| Field 30 | What the glasses do with the VARM | Order the phone uses |
|---|---|---|
| true | They hold it until ev60 or the audio, then speak | VARM after the first audio message, then ev60 at the end |
| false | They act on it on arrival and end the turn at once, with nothing spoken | Glasses' voice: ev60 before the VARM. Phone's voice: VARM after the stream end (6000), with ev392 keepalives until then |

> [!WARNING]
> With field 30 false and the usual order, every answer is silent and nothing reports an error.

Session turns (use case 7) never take this path. On that path the glasses do not speak text the phone sends, so the phone streams audio there. The English case is on [Assistant-voice-and-languages](Assistant-voice-and-languages).

## Silent faults

Each of these fails with no error and no status. The glasses take the turn and play nothing, or play only a chime.

1. A continuation audio message carries a bare DataX header, with no message type and no service tag. A tagged type 0 makes the glasses read a message of type zero, and only the first 40 ms ever decode. The phone sends continuations with no tags.
2. The ev339 mirror must go out during the audio burst. The state change lands about 90 ms after the stream header. Mirroring after the stream ends is too late. The phone mirrors from its reader, so the mirror runs during the burst.
3. The VARM goes after the first audio message, never before it. It is sent at type 1010.
4. Field 1 of the stream header must be the stream id the glasses allocated in their type 5002. Without it the glasses drop the stream before they log anything.
5. An answer goes out only when both channels are registered. An answer sent earlier streams to nothing and marks the request done, so the retry is dropped.
6. Every NetEvent writes field 4 (uncompressed size) as i64. An i32 makes the glasses discard the whole event.
7. Only one writer may use the socket. Each direction of the cipher keeps its own counter, and a second writer breaks every later frame without an error. Serialize sends with the link's lock.

## The 5005 diagnostic

The glasses report what they decoded in type 5005. The payload is text:

```
<stream-id>_<interaction-id>_<pcm-bytes>_<milliseconds>
```

The glasses decode 96 bytes of PCM per millisecond (48 kHz, mono, 16 bit). A complete answer shows pcm-bytes close to milliseconds times 96.

- pcm-bytes well below milliseconds times 96 means the first audio message only was decoded. That is fault 1 in the list above.
- Zero over zero means the glasses dropped the stream before decoding it. The usual causes are a missing field 1 in the header, or a VARM at the wrong message type.

## Timing

- The glasses wait `assistant_on_sn.default_processing_timeout_s` for an answer, 20 s by default. The timer starts when the microphone closes, about 0.3 s before ev57 reaches the phone. The value applies live when MobileConfig changes it. A separate watchdog allows 60 s, so keep it under 60.
- ev392, answering the glasses' ev63 keepalives with `extendTimeout` true, and ev61 partial answers do not extend the wait.
- Audio pacing is one message of two 20 ms packets every 40 ms.

## The canned error

When the wait runs out, the glasses stop the turn with reason TIMEOUT_WITH_USER_RECOVERY and speak a fixed line: "Open the Meta AI app on your phone to reconnect". The line adds about 5 s before ev360. ev360 then carries result 95, where a normal turn ends with 12.

## Meta Ray-Ban Display

The Display names its own tools in ev57 field 54, such as volume, brightness, battery, music, apps, maps and the camera. The phone can call one with ev311 `{1 JSON-RPC tools/call}` and gets the result on ev312 with the same JSON-RPC id. ev387 only acknowledges the call.

Field 54 is a list of servers, each with its tool names in field 2, and no descriptions. With MobileConfig `wearables_agentic_nova.forward_webmcp_requests_to_server` on, a turn while a web app offers WebMCP tools comes to the phone with those tools as well. See [Display-web-apps](Display-web-apps#webmcp-tools-and-the-assistant).

A device intent the Display understood but left to the server, in ev57 field 55, can go back to it with ev380 `{1 request id, 2 interaction id, 3 the intent}`. The Display answers ev381 `{1 request id, 2 success, 3 message}`.

Live AI brings no tool list. Visor offers its model the Display's own tools that the last question named, without the camera and without a web app's tools. When one call gets no answer, the rest of that session's calls fail at once.

> [!NOTE]
> The Display's tools and device intents follow the message tables and are not yet confirmed on a Display. Nor is whether the Display answers ev311 during Live AI.

## Custom wake words and Muse

Firmware `72387580112400100` adds Meta's Muse assistant, also named Hatch. While Meta AI is the assistant, the glasses refuse a custom wake word with "to enable this feature, opt in to Muse in the Meta AI app", unless the setting `hatch_enabled` is true. See [Settings-and-RLDrive](Settings-and-RLDrive).

To delete the wearer's phrase, turn `hatch_enabled` off, then send ev365: 1 is 0, 2 is 1, 3 an empty string, 4 empty bytes, 5 a new id. The glasses put their own wake word back, delete the recording, and turn `custom_wake_word_enabled` off. They answer with ev368: 1 success, 2 the error.

`custom_wake_word_enabled` does not stay off by itself. On firmware `75528080071300100` the glasses turn it on again in two cases:

- at each start, while the recording is on them
- when `hatch_enabled` is on, for their own "Hey Muse"

The deletion was seen on a Gen 2. The order and the two cases come from the firmware's code.

With `hatch_enabled` true, the glasses ask the server to voice each notification they read out. They start an interaction (field 5 is 10) and send ev15 TtsRequest:

| ev15 field | Content |
|---|---|
| 1 | The text, with names and messages in braces |
| 2 | An id |
| 3 | Provider |
| 4 | The glasses' voice, such as `en_GB.1`. Its first part is the language of the line |
| 5 | Speed |
| 6 | isSystemTts |
| 7 | Content locale |
| 8 | Source, such as `hatch_async` |
| 9 | Voice id |

The line can carry marks for the glasses' own voice, as in `instagram<@GENERIC>`. Visor leaves them out. It says the line in the language of field 4, and a message in braces in the language it is written in.

With no answer, they read the notification out late, and the interaction completes with status 12 about 23 s after it started. Seen in one log of firmware `74410780093900100`.

Visor answers with the audio alone: ev388, the stream header with the request's id in field 2, the Opus packets, type 6000, then ev389. It sends no VARM and no ev60. During another turn it leaves the line to the glasses, and also when it has no audio after 8 s.

Unconfirmed: whether the glasses play that answer. The names of fields 3 to 7 and 9 come from the firmware's code.

By its name, the MobileConfig parameter `wearables_hatch.live_ai_enabled_when_hatch_is_selected` allows Live AI while `hatch_enabled` is on. Visor turns it on while it is the assistant and Muse is on. This is not yet confirmed on glasses.

Firmware `75528080071300100` has a separate app for Muse, named Hatchling. Hey Meta, the touch gesture and custom wake words go to it when all three of these are on:

- the setting `hatch_enabled`, off by default
- the setting `hatchling_enabled`, on by default
- the MobileConfig parameter `wearables_project_hatchling.enabled`

Hatchling opens svc55080 for control and svc55081 for audio, and svc15 gets nothing for the question. With `hatchling_enabled` false, the question goes to svc15 as before, and custom wake words still have the `hatch_enabled` they need. Visor turns `hatchling_enabled` off while it is the assistant and Muse is on. This comes from the firmware's code and is not yet confirmed on glasses.

ev57 field 59, `wakewordInfo`, says which phrase woke the glasses: 1 beginSampleIdx, 2 endSampleIdx, 3 confidence, 4 text. Visor sends a question whose field 4 is the wearer's own phrase, not Hey Meta, to a second model.

Unconfirmed: the field is from the Display's schema. Whether the glasses fill it, and with what text for Hey Meta, is not yet seen in a capture.

## Timers and alarms

The phone keeps the timers and alarms the glasses are asked for, and the glasses ring them. The glasses ask on svc53210, `tar`:

| Type | Use |
|---|---|
| 1 | Create `{1 the timer}` |
| 3 | Update `{1 the timer}` |
| 5 | Delete `{1 a query}` |
| 7 | Query `{1 a query}`: by ids, or by type and title |
| 9 | One rang, its id in field 3. No answer |
| 10 | Asks for the whole list |

An answer has the request's type plus one. Its field 1 holds the result: `{1 empty}` for success, or `{2 {1 code, 2 message}}`. Code 4 is an update of an unknown timer, and 7 is a delete that matches nothing. After a create, field 2 of the answer is the timer as stored.

A timer holds 1 id, 2 type (0 reminder, 1 timer, 2 alarm), 6 title, 8 completed, and its trigger: 100 a date, 101 a duration or 102 days of the week.

After each change, the phone sends the whole list as type 1100, TARSyncRequest `{1 the timers, repeated, 2 a request id}`. The glasses' assistant reads it on svc15, on m0. Over 1 KB it goes in pieces, as in [Long messages](#long-messages), with 1100 as the inner type.

> [!NOTE]
> That the list belongs on svc15 comes from the firmware's code and is not yet confirmed on glasses. Visor sends it on svc53210 too.

## Voice notes

Service 201, `smartglasses_voicenotes`, announces a voice note, and svc15 carries its sound. The glasses keep no recording.

| Type on svc201 | Name | Body |
|---|---|---|
| 1 | InviteToJoin | 1 session id, 2 time in ms, 3 request id, 4 status (1 active, 2 paused), 5 start method (1 voice, 2 phone app, 3 gesture), 6 image MIME type, 7 visual context on |
| 2 | End | 1 session id, 2 reason |
| 3 | Pause or resume request | not read |
| 4 | A start asked by voice that the glasses refused, for want of the consent | empty |
| 5 | VoiceNotesAck | 1 session id, 2 request id, 3 success, 4 failure cause |
| 6 | Opens a lasting channel | not read |
| 19 to 23 | History, details and summary | not read |

The phone answers an invitation with the ack. The sound then comes on s0: a header of type 6103, the audio in type 6100 and an end of type 6101. The header is `{1 request id, 2 the format, 3 language}`, and the format is `{1 encoding, 2 sample rate, 3 channels, 4 channel map, 5 sample type}`. The encoding is 0 raw, 1 Opus, 2 Opus with metadata, 3 multistream or 4 Opus with a 4-byte little-endian length.

A pause also ends the stream. The same session id comes again when the note goes on.

The glasses offer voice notes only with `voice_notes_eap_enabled` or `assistant_on_sn.voice_memos_enabled` on, and with `wear_detection_enabled` on. They also need `live_notes_user_consented` (svc31 field 216). Without it they tell the wearer to open the Meta AI app and send type 4. The Meta app answers with a successful ack. It then writes that setting if the wearer has agreed, and asks for the consent in a notification if not. The setting can be missing on the glasses until it is first written.

> [!NOTE]
> This section comes from the firmware's code. A Ray-Ban Meta Gen 2 with `voice_notes_eap_enabled` on sends type 4 and asks the wearer to open the Meta AI app, also with `voice_memo.enable_consents` off. No note has been recorded on glasses yet.

## Attention states

The glasses report an attention state through the svc28 device state, field `assistant_attention`, type 2037. The values are UNKNOWN, IDLE, WAKE, LISTENING, PROCESSING, RESPONDING and LONG_RUNNING_SESSION_ACTIVATED. The diagram covers the five turn states.

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> WAKE: wake word heard
    WAKE --> LISTENING: microphone open
    LISTENING --> PROCESSING: ev57 sent with the question
    PROCESSING --> RESPONDING: answer audio starts
    RESPONDING --> IDLE: stream ends
    LISTENING --> IDLE: no question
```

Unconfirmed: the transitions. They are inferred from the order of events in a turn.

Reference code: [Assistant.kt](https://github.com/macedonga/visor/blob/main/core/assistant/src/commonMain/kotlin/com/macedonga/visor/core/assistant/Assistant.kt), [Oxide.kt](https://github.com/macedonga/visor/blob/main/core/assistant/src/commonMain/kotlin/com/macedonga/visor/core/assistant/Oxide.kt)

## Open questions

- The meaning of field 4 in the registration, which is 2 in every registration.
- Whether the glasses need a pause between the bring-up messages. The phone sends them back to back.
- The bodies of types 1036 and 1037 are unknown. Type 1026 may carry more than the locale.
- Whether ev71 must be sent once per interaction or once per stream. The phone sends it once per interaction id.
- The meaning of fields 7 and 19 in the stream header. The phone sends 1 for both.
- Field 13 (speakRequestVoiceId) on the glasses' voice path. The phone fills it in. Whether it has any effect is unconfirmed.
- Whether non-streaming with speakRequestText can speak. The phone does not use it.
- The meaning of the fixed intent IN:GET_WEATHER in ev342.
- The transitions of the attention states.
- Whether a second turn on the same link works in every case.
- Whether an event over 1 KB sent whole is lost, or only slower.
- Why some firmware sends svc15 events without the 9000 envelope.
- Whether the glasses take a VARM that holds only the start of the answer.
- Whether the glasses play an answer to ev15, and which of its fields they fill.
- Whether the timer list on svc15 has the glasses ring a timer the phone keeps.
- Which encoding the glasses use for voice notes, and whether a note starts once the consent is written.
- Which firmware sends an early ev57 while the microphone is open, and whether it depends on the phone's OS.

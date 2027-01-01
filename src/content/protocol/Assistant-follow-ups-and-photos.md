This page covers three parts of the assistant that involve the phone: follow-up questions that arrive as audio only, photos for questions about what the wearer sees, and Live AI. It also lists the MobileConfig switches that gate these features. The wire basics are on [Assistant-protocol](Assistant-protocol), and the event ids are on [Assistant-events](Assistant-events).

## Follow-ups the glasses open

An answer can ask the glasses to listen again. ev60 fulfillment result field 3 (requiresAnswer) or field 11 (shouldSmartFollowUp) makes them close the turn and open a new one by themselves, without the wake word. Their own recognition then sends ev57 for the reply, with field 11 set to 3 after an answer that asked something, or 5 after any other. See [Ending a turn](Assistant-protocol#ending-a-turn).

This is the only way to get a follow-up when the glasses speak the answer in their own voice: their microphone closes when the question ends, and no audio comes after the answer.

## Follow-ups without ev57

After a streamed answer, the glasses can keep the microphone open on the s0 stream. They send no ev57 for that follow-up. The phone must work out the question from the audio.

Each time the glasses open the microphone for an interaction, the phone listens. When an utterance ends, the phone waits 1.2 s for a possible ev57 and then takes one of three branches. It does not wait in a session whose first question was left to the phone, because no ev57 comes there:

1. The glasses already sent ev57 for this interaction, and it is not answered yet. The phone does nothing. The glasses' own recognition handles the question.
2. The interaction has an answer that was spoken. The utterance is a follow-up. The phone opens a new sub-interaction with a random id, sends ev71 with the start time, and answers that id.
3. No ev57 came and no answer was spoken. The whole question was left to the phone. A wake word alone is ignored. Otherwise, once the microphone stream ends and 1 s passes without a new word, or 3 s in all, the phone answers the utterance as the question. In a session turn, the answer to this first question goes under the turn id from StartInteraction field 18.40, not under the session id of the microphone stream. Two pairs on Android 16 firmware played no sound for answers under the session id (#197, #265). The phone sends ev337 and ev71 for that turn when it takes the question, before it makes the answer. On one of these pairs four first answers stayed silent when ev71 went out only with the answer, while follow-ups, whose ev71 goes out early, were heard. A session turn always gets the 3 s. Some glasses keep the microphone open after the question, so the phone waits for the stream end only 4 s. With a 10 s wait, one Ray-Ban Meta audio-only pair timed out before the answer came (#170). The phone remembers the voice of a session that kept the microphone open and closed without any ev57, `en_US.mai_01` for example. In the next session with that voice it skips the 1.2 s and the 4 s, and answers after 1 s without a new word. An ev57 in a session makes it forget the voice.

The glasses close a session some seconds after an answer when they hear nothing more, with an ev360 that names the first turn and has a result other than 12. An answer that comes later is not heard, so the phone does not send it.

A follow-up is answered only after the previous answer has reached the glasses. A follow-up that asks about the view can also ask for a photo.

Sequence of a follow-up:

```mermaid
sequenceDiagram
    participant Glasses
    participant Phone
    Glasses->>Phone: ev57 question, microphone on s0
    Phone->>Phone: make the answer
    Phone->>Glasses: ev71, ev52, ev342, VARM or stream
    Glasses->>Phone: s0 Opus chunks, no ev57
    Phone->>Phone: decode the audio and recognize the speech
    Phone->>Phone: wait for an ev57 that does not come
    Phone->>Glasses: ev71 with a new sub-interaction id
    Phone->>Phone: make the follow-up answer
    Phone->>Glasses: ev71, ev52, ev342, VARM or stream
```

### The audio framing on s0

Each s0 chunk holds one or more Opus packets in one of three layouts. A record that a chunk cuts off goes on in the next chunk. A length over 4096 is no record. The phone tells them apart by the first four bytes. Read as big-endian, a little-endian length is far larger than the chunk.

| Layout | Bytes | Used for |
|---|---|---|
| Timed record | `[u32 LE len][u32 LE ms][u32 BE opus len][u32 BE range][opus]` | Follow-ups and Hey Meta turns, with a time on the glasses' clock |
| Bare record | `[u32 BE len][opus]` | Italian questions, with no time |
| Grouped record | `[u32 LE len][u32 LE ms][5 bytes]`, then `[u32 LE opus len][opus]` up to `len` | Audio-only glasses (orca) |

Offsets in a timed record: the Opus length is at byte 8, the range at byte 12, and the packet starts at byte 16. A bare record starts its packet at byte 4. One capture showed a bare record as `[u32 BE len][u32 range][opus]`, with `len` counting both: its packet starts at byte 8. A reader can try byte 4, then byte 8, and keep the offset that decodes.

Firmware from 2024 sends the same bytes, but `len` counts only the Opus (#288). The packet starts at byte 8 and the record ends 4 bytes later than `len` says. A reader can tell by where the next length is: at `4 + len`, or at `8 + len`.

In a grouped record, `len` counts the bytes after itself. The five bytes after the time are `01 00 00 00 00` in every record seen and are not decoded. The first packet length is at byte 13. The packets seen from orca are 40 bytes long and start with TOC byte `0xb8`, 20 ms of CELT wideband audio. The phone takes a record as grouped when its byte 8, read as a timed record's Opus length, does not fit the chunk.

Some groups use the other byte order and carry the range: `[u32 LE len][u32 LE ms][1 byte][u32 BE rest]`, then `[u32 BE opus len][u32 BE range][opus]` up to `len` (#201). `rest` is `len` minus 9, and in a group with one packet the Opus length is `rest` minus 8. The packet starts at byte 21. The packets seen start with TOC byte `0x48`, 20 ms of SILK wideband audio. A group with `len` 9 is empty.

An Opus packet can also hold two streams: the first with its own size, as in RFC 6716 appendix B, and the second as a normal packet of the same duration. Visor hears the first.

Unconfirmed: which glasses send two streams. Ray-Ban Meta (Gen 1) is expected to.

## Photos for questions about the view

A question about what the wearer sees needs a photo. The glasses take it and send it on svc53, or on airship namespace `Sharing`. The phone answers with the photo attached to the question.

> [!IMPORTANT]
> The glasses refuse every question about the view, with their own line "turn on camera use under Meta AI in device settings", while either of the settings `cloud_ai_understanding_enabled` or `camera_use_enabled` is false. Both are true at the factory.

### When a question counts as visual

The phone treats a turn as visual when one of these holds:

- The glasses took a photo or have one ready in the request.
- A photo came on svc53 after the microphone opened for this question, and the glasses sent no request of their own.
- The request says the glasses want an image.
- The glasses hear the question's language, and their intent ends in `DESCRIBE_IMAGE`, `CAPTION_IMAGE`, `TRANSLATE_IMAGE`, `CAPTURE_COPY_TEXT`, `CAPTURE_SHARE_TEXT` or `CAPTURE_SCAN_QR`. The phone then asks for the photo itself.

The request fields are: field 2 `understanding`, with field 4 `visualContext` and field 5 `imageCaptureConfirmation`. Inside `visualContext`, field 3 is the image uuid, field 4 or 16 is inline image bytes, field 8 is a capture handle, and field 20 is `requiresImageCapture`. Field 55 `onDeviceIntent` holds the intent in field 1 and `multimodalInvocationConfirmed` in field 8.

### Getting the photo

The phone looks for the photo in this order:

1. A photo that already arrived on svc53 with the same image id. A question only the phone heard has no ev57 and names no id, yet the glasses may have sent its photo 3 to 10 s before (seen on a Ray-Ban Meta Gen 2, where an ev73 then brings an ev74 and no second photo). Take the last one that came since the microphone opened, and keep it under its id, in case their own ev57 still comes.
2. An inline image inside the ev57 request.
3. If the glasses did not capture one, the phone sends ev73 RemoteImageCaptureRequest with field 1 false, field 2 true, field 3 false and field 4 the interaction id. If they did, the phone waits for the photo.
4. The phone waits for the photo. It may come on svc53, or as an airship file on namespace `Sharing`, often before ev57. A phone keeps the last `Sharing` photo for a few seconds so that it can go with the next visual question.
5. ev74 RemoteImageCaptureResponse marks the pending photo as answered. The image itself comes separately. On glasses that keep the microphone open past the question, it can come only with their own ev57, about 9 s after the phone heard the question.
6. If no photo arrives, the phone answers without one.

svc53 carries the photo in three messages:

| Type | Payload | Notes |
|---|---|---|
| 1 | image id, 16 raw bytes | Opens the photo. Can arrive before the question |
| 2 | HEIC bytes in pieces | Appended in order. The image may start at byte 0, at a JPEG start marker, or at an `ftyp` box for HEIC |
| 3 | empty | Closes the photo and keeps it by id |

Sequence of a photo question:

```mermaid
sequenceDiagram
    participant Glasses
    participant Phone
    Glasses->>Phone: ev57 with visual context
    Phone->>Phone: check svc53 photos and inline image
    Phone->>Glasses: ev73 RemoteImageCaptureRequest if no photo
    Glasses->>Phone: ev74 RemoteImageCaptureResponse
    Glasses->>Phone: svc53 type 1 id, type 2 HEIC, type 3 end
    Phone->>Phone: make the answer with the picture
    Phone->>Glasses: answer as in one Hey Meta turn
```

### Text in the photo

For a question about text, such as "what does this say", the glasses run their own OCR on the photo and send the result as ev65 MmaiInteractionRequest, 0.1 to 0.5 s after ev57.

| ev65 field | Content |
|---|---|
| 1 | Interaction id |
| 2 | OCR result: base64 of gzip of a compact Thrift struct |
| 3 | OCR patch uuids, often empty |

The OCR struct holds the lines (field 1), each with a box, the word indices and a script such as `latin` or `cjk`, sorted from top to bottom. It also holds the words (field 2, with the text in field 2), the overall box (3) and the image size (8). The struct uses Thrift type 13 for floats, 4 bytes big-endian, which plain compact Thrift readers do not know.

The glasses decide per question whether to run OCR. The result is extra context next to the normal ev57 and its photo.

The ev57 can carry the text itself, in `visualContext` field 1, packed as in ev65 or plain. Field 10 is `requiresOcr`. Visor waits for ev65 up to 1.5 s after the question arrived, and only 0.5 s when field 10 is false and the photo is there.

Unconfirmed: whether field 10 announces an ev65.

On Meta Ray-Ban Display, once the phone has opened svc26, the assistant's photo also comes through the sharing service as an AssistantOffloadIntent. See [Display-phone-services](Display-phone-services#sharing-photos).

## Live AI

Live AI is a continuous session. The glasses stream the camera and the microphone to the phone. The phone answers each utterance with the latest camera frame, or passes both streams to a model that takes them live. The steps:

1. The glasses switch the session to mode 2, LIVE_AI, with ev289. The phone starts the camera stream for the session, on this event or on step 2, whichever comes first. Live AI frames are 432 by 576 pixels, from the glasses' MobileConfig.
2. The glasses send START_INTERACTION with use case 3. The phone answers with ev265, then ev263 twice, then an ev392 AsrStartListening keep-alive. The phone then accepts the microphone stream.
3. The first microphone chunk is acknowledged with ev262 for audio, then ev261 with a server name. The first camera frame is acknowledged the same way with type 2.
4. For each utterance, the phone sends ev71 with a new sub-interaction id and the start time, then ev52 with the text and the end time. It answers with the latest frame and speaks the answer. Visor joins what is said within 0.7 s of a pause into one utterance, for 8 s at most. A new utterance ends the sub-interaction that runs. Its stream still gets its end, type 6000, before the next one opens. No ev60 goes out for an utterance, because in Live AI it is how the session ends. See step 6.
5. Periodically the phone sends ev302 FrameKeepAlive and ev392 KeepWearableAirSessionAlive.
6. The session ends on ev289 with another mode, on ev339 with state 0, on ev360 RemoteInteractionComplete, or when the link goes. The phone then stops the camera stream.
   The phone can end it too, with an ev60 whose field 1 is the Live AI interaction's own id. The glasses' firmware (75528080071300100) takes that for a normal end when the fulfillment result has no interactionResult (field 12). An ev60 for another id does nothing there. Visor sends it when the wearer asks to stop Live AI, and one owner reports that this ends the session.
   The glasses can also end the session themselves. ev360 field 2 then holds another result than 12.

### Pauses

ev264 LiveAiStateUpdate `{1: interaction id, 2: state, 3: bool}` tells where the session is. The states are from the firmware's own names:

| State | Name |
|---|---|
| 1 | RUNNING |
| 2 | PAUSED |
| 3 | RESUMED |
| 4 | SYSTEM_INITIATED_PAUSED |
| 5 | VIDEO_OCR_PAUSED |
| 6 | INTERACTION_PAUSED |
| 7 | STOPPED |

For an incoming call, the glasses send state 2 and stop the camera stream with the reason "user pause" (13). They start audio and video again themselves when the session goes on. The phone must not start the camera in the meantime. In one log it did, and the session ended 4 s later with result 54. An answered call ends the session with result 48.

While a session runs, the glasses announce no calls and no messages. Their assistant drops both, with the log lines "ICA within live ai session disabled, dropping notification" and "IMA within live ai session disabled, dropping notification". The rule is read from the firmware, and one owner hears neither during a session. For calls it has a flag, `assistant_on_sn.live_ai_ica_notifications_enabled`, not tried on glasses. A dropped message is not read later, so Visor sends the messages of a session after it ends. Visor sends a message after 2 minutes at most on a Display, which also shows it.

### Why a session ended

The results of ev360 that Live AI uses, by the firmware's names:

| Result | Name | What the glasses say |
|---|---|---|
| 12 | SUCCESS | |
| 32, 34 | HINGE_CLOSE, DOFF | |
| 40, 41, 43 | LIVE_AI_SERVER_UNRECOVERABLE_ERROR, PAYLOAD_STALL, HEALTH_UPDATE_TIMEOUT | |
| 42 | LIVE_AI_SERVER_INITIATION_TIMEOUT | "Glasses camera unavailable. Unable to start Live AI. Try again later." |
| 44, 45, 46 | LOW_BATTERY, CAPTURE_LED_BLOCKED, THERMAL_THRESHOLD | |
| 47 | CAMERA_FAILURE | A line of its own |
| 48 | PHONE_CALL | |
| 49, 53 | PAUSED_TIMEOUT, USER_PAUSE | |
| 54 | HIGHER_PRIORITY_APP_LAUNCH_PREEMPT | Nothing |
| 71, 72 | MSS_START_TIMEOUT, MSS_FAILED_TO_START | The line of 42 |

The line of 42 is the general one for a session that did not get started, so it does not always mean the camera. Result 42 comes when the phone's acknowledgements (step 3) stay out, also when the camera already ran before the session. The names and the lines are read from the firmware (75528080071300100). Only 12 and 54 have been seen from glasses. An empty cell means that nobody looked for a line.

## MobileConfig switches for the assistant

The glasses hold Meta's switches for these features in MobileConfig. See [MobileConfig](MobileConfig) for how they are read and written.

| Switch | Feature | What it does |
|---|---|---|
| wearables_language_tutor.enabled (key 653) | Live AI | The Live AI check. When false, the glasses refuse Live AI with a spoken line. The same switch also enables the language tutor |
| assistant_on_sn.metaai_mmai_live_enabled | Live AI | Effect not confirmed |
| assistant_on_sn.enable_mmai_live_session | Live AI | Effect not confirmed |
| assistant_on_sn.follow_up_chatty_domains_enabled | Chatty follow-ups | Keeps listening after more kinds of answers |
| assistant_on_sn.follow_up_inactive_earcon_enabled | Chatty follow-ups | Plays a sound when listening stops |
| wearables_ai_phone_call.followup_ww_endpointing_override_ms | Follow-up timing | Replaces the follow-up endpointer time in ms, when set |
| live_ai.sub_interaction_timeout_ms | Live AI | Length of the sub-interaction timer, in ms |
| assistant_on_hn.live_ai_image_res_width and _height | Live AI | Size of the frame capture image reader |
| wearables_ai_phone_call.session_centric_air_infra | English answers | Turns the session path on. See [Assistant-voice-and-languages](Assistant-voice-and-languages#english-and-the-session-path) |

Some switches apply only after the glasses restart.

Reference code: [GlassesEars.kt](https://github.com/macedonga/visor/blob/main/core/assistant/src/androidMain/kotlin/com/macedonga/visor/core/assistant/GlassesEars.kt), [GlassesPhotos.kt](https://github.com/macedonga/visor/blob/main/core/assistant/src/commonMain/kotlin/com/macedonga/visor/core/assistant/GlassesPhotos.kt), [LiveAi.kt](https://github.com/macedonga/visor/blob/main/core/assistant/src/commonMain/kotlin/com/macedonga/visor/core/assistant/LiveAi.kt), [Assistant.kt](https://github.com/macedonga/visor/blob/main/core/assistant/src/commonMain/kotlin/com/macedonga/visor/core/assistant/Assistant.kt)

## Open questions

- Whether the second ev71 for a follow-up matters. The phone sends ev71 when it takes the utterance, then again in the answer preamble.
- Whether the early ev71 is all a session's first answer needs. It follows from one log and is not confirmed on glasses.
- Whether the voice or the glasses decide that a session gets no ev57. In the logs of one pair all 112 sessions ran with `en_US.mai_01` and none got one.
- What `requiresOcr` announces.
- Which glasses send two Opus streams in one packet.
- Whether Italian questions use the bare s0 layout on the glasses is not confirmed.
- On which firmware a bare record carries a range that `len` counts.
- Whether glasses on 2024 firmware speak whole answers when the VARM follows the audio.
- The meaning of the range field in the timed record is unknown.
- The exact effect of the chatty follow-up switches and the Live AI switches is not known.
- Which switches need a restart to take effect, and whether writes apply without one, is not known for each switch.

An iPhone reaches the glasses over the same Bluetooth LE L2CAP link as any phone, and runs the same AirShield session on it. iOS also links the glasses by itself, for iAP2, ANCS, HFP, MAP, PBAP and AVRCP. Once the phone says it is an iPhone, the glasses move notifications, texts, app launches and music onto those iOS links.

## The link

An iPhone app reaches the glasses only over Bluetooth LE: iOS gives apps no RFCOMM and no Wi-Fi Direct.

```mermaid
flowchart LR
    App["Phone app"] -->|"LE L2CAP, AirShield"| Glasses["Glasses"]
    App -->|"Wi-Fi, the glasses' own network"| Glasses
    iOS["iOS itself"] -->|"iAP2 on RFCOMM channel 4"| Glasses
    Glasses -->|"ANCS, MAP, PBAP, HFP, AVRCP"| iOS
```

### Bluetooth LE

The glasses advertise service `0xFD5F` with manufacturer data for company 427, and nothing Apple-specific. The PSM characteristic `05acbe9f-6f61-4ca9-80bf-c8bbb52991c0` in that service is read and notify, and its value is `00 00`, then the PSM, little-endian. Ray-Ban Meta Gen 2 gives PSM 128.

Reading the PSM characteristic needs an encrypted link. On an iPhone, the first read fails with insufficient encryption and iOS pairs. Read again until the value comes: 1.5 s apart, five times, is enough. Then open the L2CAP channel. While the link is still encrypting, the glasses can refuse the open too; open again 1.5 s later.

A phone that subscribes to the PSM characteristic becomes the glasses' keep-alive device. When its L2CAP channel drops while LE stays up, the glasses notify on the characteristic every 10 s, until the channel is open again. Each notification is the phone's cue to reopen it.

A keep-alive notification is one byte, `00`. It is not the PSM, which comes only from a read. A notification that arrives while a read waits is not the read's answer: take only a value of 2 bytes or more as the PSM. The glasses send 4, and a Neural Band can send 2. The glasses also send the byte when their own side asks for a ping (Nexus `FOA_GATT_PING`, 4296, with the all-zero UUID). An iPhone app woken in the background by it has a few seconds of run time. Ask iOS for more before the press's audio comes.

The glasses do not check who made the phone. They read the phone's Device Information and PnP ID only to log them.

### iAP2

The glasses carry an Apple MFi authentication coprocessor. iOS links them as an External Accessory over iAP2 on RFCOMM channel 4, once the glasses are paired for Classic. A phone app cannot open that channel; iOS does.

The glasses identify as "Ray-Ban Meta (Gen 2)" or "Meta RB Display", manufacturer "Meta", with App Match team `HXH6UQBHD4`. They offer only External Accessory sessions and app launch: no Now Playing, communications, location or file transfer.

| Id | External Accessory protocol | Carries |
|---|---|---|
| 80 | `com.facebook.stella` | An AirShield session, as RFCOMM does |
| 81 | `com.spotify.go` | Not the phone app's link |
| 82 | `com.amazon.btforhearable` | Not the phone app's link |
| 83 | `com.meta.ar-ecosystem.v1` | Partner apps' bridge |
| 84 | `com.meta.ar.wearable` | An AirShield session, as RFCOMM does |
| 85 | `com.spotify.external-accessory.v1` | Not the phone app's link. Meta Ray-Ban Display only |

Meta's SDK for other makers' iPhone apps, the Wearables Device Access Toolkit 1.2.0, carries an External Accessory link. It asks for `com.meta.ar.wearable` in the app's `UISupportedExternalAccessoryProtocols`, which points to protocol 84 being open to apps outside team `HXH6UQBHD4`. Its sample apps do not list the protocol. Meta's own iPhone app lists `com.facebook.stella`, protocol 80. Build on the LE link.

svc10 `SetBtcConnectionMode` (`0x1022`) with mode 2 adds a hold. While any hold remains, the glasses connect only iAP2 over Classic. Channels that hold get `0x1023` when iAP2 connects or disconnects, and on a second hold.

### Wi-Fi

An iPhone cannot form a Wi-Fi Direct group. The glasses host a network instead: svc10 `CreateSoftApNetwork`, as in [Wi-Fi Direct](Wi-Fi-Direct). The phone joins it by SSID and password and opens TCP to the address and port the glasses return. The network has no internet. Meta's iPhone SDK joins it through `NEHotspotConfiguration`, each time a stream starts. That call needs Apple's Hotspot entitlement, which Apple gives to paid developer accounts only.

On iOS 18 an app with that entitlement can add the network once as an accessory with AccessorySetupKit, and later joins ask the user nothing. The app declares `NSAccessorySetupKitSupports` with `WiFi`, shows one picker for an `ASDiscoveryDescriptor` that names the SSID, and joins with `joinAccessoryHotspot(_:passphrase:)`. The SSID must stay the same for the pair.

Meta's iPhone app makes the network's password itself and keeps it, with the name, for each pair. It joins with `joinOnce` off, waits up to 15 s, and takes "already associated" as joined. For later imports it has a joiner that makes no iOS call and only waits for the phone's Wi-Fi address to change. It takes the phone to be on the network when that address changes, or when the glasses send svc10 `0x1017`. Then it opens TCP, secures that link with AirShield, and switches the session it holds over Bluetooth to it. Visor on Android opens a second session over Wi-Fi instead.

The glasses can also join a network the phone is on, with svc10 JoinAccessPoint, and the phone then connects to the address in the answer. Meta's iPhone app does this for automatic import only. It needs no entitlement, only the Local Network permission.

The glasses also publish Wi-Fi Aware with pairing, through svc10 `0x1024` to `0x102f`. Bootstrapping is by PIN: the first 6 digits of an 8-digit key. Meta's iPhone SDK uses it from iOS 26.5, and Meta's own app from iOS 26.3, on the service `_meta-datax._tcp`. The iPhone subscribes and the glasses publish. The publish request names port 20203, protocol 6 and the vendor "Meta". The pairing name is the glasses' Bluetooth name, a space, and the last four characters of the serial in upper case. The glasses make the PIN: the app asks for it on svc10 and shows it, and the user types it into the iPhone's pairing prompt. Without a pairing the app falls back to the glasses' own network. svc10 also has `0x1036` for how a pairing ended, and `0x1037` and `0x1038` for a status request and its answer.

iAP2 Wi-Fi information sharing, iOS handing its own network to the glasses, is off. The phone sends Wi-Fi credentials over the glasses' protocol, as any phone does.

## Saying it is an iPhone

The link setup and trust carry no OS. Seven fields do, in four numberings:

| Field | iPhone | Android |
|---|---|---|
| svc100 AppInfo field 1 | 1 | 2 |
| svc15 message type naming the paired phone | 10 | 11 |
| svc7009 SessionStartRequest field 7 | 1 | 2 |
| svc11006 PhoneBookSyncResponse field 4 | 2 | 1 |
| svc42 NavInitChannelRequest field 1 | 0 | 1 |
| svc9002 Stats companionOS | 0 | 1 |
| svc75 PairedPhoneOS field 1 | 0 | 1 |

A 0 is the proto3 default: the field is left out and the message still sent.

### svc100

Answer every type 1 GET_INFO with type 2 AppInfo: 1 platform 1, 2 app version, 3 the iOS version, 4 "Apple", 5 a phone id, 6 the model identifier. The iOS version is a plain string. Each Display app asks on its own channel and waits 5 s. Without an answer the app takes the phone for not Android: the assistant's images come at the iOS size, 150 instead of 600.

### svc15

After the init response, send type 10 with the same body as type 11, `{1: "<epoch ms>-<uuid>"}`. Meta's iPhone app then sends type 1015 with its bundle id, type 1512 with the four bytes `03 00 00 00`, and types 8000, 1523 and 1520, all empty, in that order. The glasses keep the paired type across a reboot. Type 11 also clears the stored bundle id, so an iPhone never sends it.

| Type | Direction | Body |
|---|---|---|
| 10 | Phone to glasses | PairedDevice: the paired phone is an iPhone |
| 1011 | Glasses to phone | An incoming text, as a MAP bMessage |
| 1013 | Phone to glasses | An app's bundle id, bare UTF-8. The glasses ask iOS over iAP2 to launch it |
| 1014 | Glasses to phone | Empty when the launch went through, else the error's name, such as `NotSupported` |
| 1015 | Phone to glasses | The companion app's bundle id, bare UTF-8 |
| 1034 | Phone to glasses | MapMessage: a text for the glasses to send over MAP |
| 1510 | Phone to glasses | A Bluetooth profile to connect, as 8 bytes little-endian: 17 for PBAP, 18 for MAP |
| 1512 | Phone to glasses | `03 00 00 00` |
| 1520 | Phone to glasses | Empty. Starts the glasses' ANCS client |
| 1521 | Glasses to phone | A notification the ANCS client received, as JSON |
| 1522 | Glasses to phone | A notification's message, once read |
| 1523 | Both ways | From the phone, empty: phone state subscription. From the glasses: a call's state |
| 1532 | Glasses to phone | The outcome of a 1034 |
| 8000 | Phone to glasses | Empty |

The glasses launch the 1015 app over iAP2 only once the assistant has disconnected, and retry while iAP2 is down. With type 10, assistant actions that open a phone app go over iAP2 too.

## Notifications

The glasses read an iPhone's notifications themselves, over ANCS. The phone does not mirror them on svc46; it sends only its own. A notification that reaches both paths is dropped as a duplicate.

The ANCS client stays quiet until one of three things turns it on: svc15 type 1520, svc81 type 1, or the setting `sg_allow_mirrored_notifications` turning on. iOS asks the user to allow it the first time, and the switch stays in the iPhone's Bluetooth settings, on the glasses' page: **Share System Notifications**. Meta's iPhone app connects Bluetooth LE with the option `CBConnectPeripheralOptionRequiresANCS` and follows the ANCS authorization iOS reports for the glasses.

Meta Ray-Ban Display filters more:

- With `sg_allow_mirrored_notifications` off it does not turn ANCS on, and drops every notification.
- It drops `com.apple.MobileSMS`: texts come over MAP.
- It drops the Facebook, Messenger, Instagram and WhatsApp apps.
- It skips notifications that were there before it connected.

After 1520 the glasses relay what ANCS reads to the phone, 1521 for each new notification and 1522 for its message. 1521 is a JSON object with the keys `identifier`, `app`, `title`, `subtitle`, `message`, `timestamp`, `positiveLabel`, `positive`, `negativeLabel` and `negative`. Meta's iPhone app reads 1521 and ignores 1522.

The glasses get an iPhone app's icon from the phone. They ask on svc9000 with a RequestQuery whose url has the scheme `itunessiconlookup`. Meta's app looks the bundle id up at `https://itunes.apple.com/lookup` and answers with the artwork: see [Display internet](Display-internet).

### svc81, btc_profiles_activation

| Type | Direction | Body |
|---|---|---|
| 1 | Phone to glasses | Empty. Turn ANCS on |
| 2 | Glasses to phone | One byte, `0xFF`, only when ANCS came on |
| 5 | Phone to glasses | One byte: `0x11` connect the PBAP client, `0x12` the MAP client |
| 20, 21, 22 | Glasses to phone | PBAP, MAP and ANCS state |

svc28 type 2025 reports the same links in DeviceState field 19: see [Device state and build info](Device-state-and-build-info).

## Texts, calls and music

- **Texts** come over MAP, and reach the user only with the native provider on in the messaging settings. Meta Ray-Ban Display takes them only from MAP. On Ray-Ban Meta Gen 2, MAP and PBAP connect only while the iPhone's iAP2 link is up. Meta's iPhone app asks the glasses to connect both with svc15 type 1510, PBAP first. The user allows them in the iPhone's Bluetooth settings, on the glasses' page: **Show Notifications** and **Sync Contacts**. iOS refuses the MAP link while another device with message notifications holds it.
- **Sending a text**: the phone hands it to the glasses on svc15 type 1034. The glasses send it over MAP and answer on type 1532.
- **Replies** to texts depend on the iPhone: the glasses ask the user to turn on iMessage, or Meta AI's notifications, in the iPhone's settings.
- **Calls** use the glasses' HFP hands-free client, with any phone. The glasses dial a contact they hold themselves, so the iPhone has nothing to confirm. From firmware 131 the phone can also hand them any number, on svc15 type 1041 `{1 number, 2 interaction id}`. They answer nothing, so the phone watches its own calls to see one start. An iPhone app in the background cannot open a `tel:` link on its own. The glasses report their battery with `AT+XAPL` and `AT+IPHONEACCEV`, so iOS shows it.
- **Contacts and recent calls** come over PBAP, once the user lets the glasses sync contacts in the iPhone's Bluetooth settings. Meta's iPhone app also copies the contacts into `contacts_native`, as with an Android phone: see [Notifications and contacts](Notifications-and-contacts). Answer svc11006 with field 4 = 2 and no call log, and svc70 type 11 with an empty list.
- **Music** runs over AVRCP. The glasses' Apple Media Service client is off. Meta Ray-Ban Display takes cover art over AVRCP 1.6 BIP; its music screen waits for svc9012 only with an Android phone. iOS lets no app control another's player, but from firmware 130 the glasses do it for the phone: svc15 type 1120 `{1 operation, 2 command id}` makes them press the media key over AVRCP. The operations are 1 pause, 2 resume, 5 next, 6 previous, 8 play and, from firmware 131, 14 rewind. 6 presses the previous key twice, 14 once. Shuffle and repeat (9 to 13) go through a music partner instead, and 3, 4 and 7 (like, dislike, neither) are refused.
- **Time** comes on svc15000, as with any phone.

## Meta Ray-Ban Display apps

With platform 1:

- Assistant images come at the iOS size.
- The launcher shows an iMessage tile in place of Messages.
- The Phone app says that only mobile phone calls are shown.
- Links in the WhatsApp setup open `meta-ai://devices/settings?settingskey=updates`.

## Open questions

- Does iOS let an app outside team `HXH6UQBHD4` open External Accessory protocol 84, as Meta's SDK expects? Is 80 open too?
- Is an External Accessory session framed as RFCOMM is, `4 + length`?
- Does an unbonded L2CAP open on PSM 128 fail?
- Does a pairing made over LE give the Classic bond iAP2 needs, or must the user pair in the iPhone's settings?
- What does 1522 carry?
- What do svc15 types 1512 and 8000 turn on?
- Does type 1520 alone bring up the iPhone's prompt to share notifications?
- Does Ray-Ban Meta Gen 2 act on type 1510?
- Do the glasses dial the number of a type 1041? It is read from firmware 131, not yet tried on a pair.
- Do the glasses press the key of a type 1120 while an answer is open? It is read from firmware 130 and 131, not yet tried on a pair.
- Does iOS launch the 1015 app silently, with an alert, or not at all?
- With type 10 and no iAP2, MAP or ANCS link, do features fail or fall back to the phone app?
- Which message sets `sg_allow_mirrored_notifications`? It has no svc31 field, and Meta's iPhone app does not write it on svc31.
- Does the iPhone serve AVRCP cover art, and does Meta Ray-Ban Display show it after type 10?
- Does Wi-Fi Aware on `_meta-datax._tcp` pair with an iPhone app that is not Meta's?
- Does iOS rejoin the glasses' network by itself once it knows it?

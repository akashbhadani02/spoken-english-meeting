// CHANGE THIS AFTER DEPLOYING RENDER

const SOCKET_SERVER_URL =
    "https://spoken-english-meeting.onrender.com";


// ==========================================
// CONNECT SOCKET.IO
// ==========================================

const socket =
    io(
        SOCKET_SERVER_URL,
        {
            transports: [
                "websocket",
                "polling"
            ]
        }
    );


// ==========================================
// USER DATA
// ==========================================

const params =
    new URLSearchParams(
        window.location.search
    );


const roomId =
    params
        .get("room");


const name =
    localStorage
        .getItem(
            "meetingName"
        );


const role =
    localStorage
        .getItem(
            "meetingRole"
        ) ||
    "student";


// ==========================================
// CHECK DATA
// ==========================================

if (
    !roomId ||
    !name
) {

    window.location.href =
        "index.html";

}


// ==========================================
// ELEMENTS
// ==========================================

const localVideo =
    document.getElementById(
        "localVideo"
    );


const videoGrid =
    document.getElementById(
        "videoGrid"
    );


const roomName =
    document.getElementById(
        "roomName"
    );


const localName =
    document.getElementById(
        "localName"
    );


const localRole =
    document.getElementById(
        "localRole"
    );


const onlineCount =
    document.getElementById(
        "onlineCount"
    );


const participantsList =
    document.getElementById(
        "participantsList"
    );


const chatMessages =
    document.getElementById(
        "chatMessages"
    );


const chatInput =
    document.getElementById(
        "chatInput"
    );


const sidePanel =
    document.getElementById(
        "sidePanel"
    );


// ==========================================
// STATE
// ==========================================

let localStream =
    null;


let screenStream =
    null;


let isScreenSharing =
    false;


let micEnabled =
    true;


let cameraEnabled =
    true;


let handRaised =
    false;


const peers =
    {};


const remoteVideos =
    {};


// ==========================================
// WEBRTC
// ==========================================

const rtcConfig = {
    iceServers: [
        {
            urls: [
                "stun:stun.l.google.com:19302",
                "stun:stun1.l.google.com:19302"
            ]
        },
        {
            urls: [
                "turn:openrelay.metered.ca:80",
                "turn:openrelay.metered.ca:443",
                "turn:openrelay.metered.ca:443?transport=tcp"
            ],
            username: "openrelayproject",
            credential: "openrelayproject"
        }
    ],
    iceCandidatePoolSize: 10
};


// ==========================================
// UI
// ==========================================

roomName.textContent =
    roomId;


localName.textContent =
    name;


localRole.textContent =

    role ===
        "teacher"

        ? "Teacher"

        : "Student";


// ==========================================
// START
// ==========================================

startMeeting();


async function startMeeting() {


    try {


        localStream =

            await navigator
                .mediaDevices
                .getUserMedia(

                    {
                        video:
                            true,

                        audio:
                            true
                    }

                );


        localVideo.srcObject =
            localStream;


        socket.emit(

            "join-room",

            {

                roomId:
                    roomId,

                name:
                    name,

                role:
                    role

            }

        );


    }

    catch (
    error
    ) {


        console.error(
            error
        );


        alert(

            "Camera and microphone permission is required."

        );


    }

}


// ==========================================
// EXISTING USERS
// ==========================================

socket.on("existing-users", async (users) => {

    console.log("Existing Users :", users);

    for (const user of users) {

        const peer = createPeerConnection(
            user.socketId,
            true
        );

        try {

            const offer = await peer.createOffer({

                offerToReceiveAudio: true,
                offerToReceiveVideo: true

            });

            await peer.setLocalDescription(offer);

            socket.emit("offer", {

                target: user.socketId,

                offer: offer

            });

        } catch (err) {

            console.error(err);

        }

    }

});

// ==========================================
// NEW USER
// ==========================================

socket.on("user-joined", async (user) => {

    console.log("User Joined :", user.name);

    const peer = createPeerConnection(
        user.socketId,
        true
    );

    try {

        const offer = await peer.createOffer({

            offerToReceiveAudio: true,
            offerToReceiveVideo: true

        });

        await peer.setLocalDescription(offer);

        socket.emit("offer", {

            target: user.socketId,

            offer: offer

        });

    } catch (err) {

        console.error("Offer Error :", err);

    }

});
// ==========================================
// CREATE PEER
// ==========================================

function createPeerConnection(

    userId,

    initiator

) {


    if (
        peers[userId]
    ) {

        return peers[userId];

    }


    const peer =

        new RTCPeerConnection(

            rtcConfig

        );


    peers[userId] =
        peer;


    // Add local media

    if (
        localStream
    ) {


        localStream
            .getTracks()
            .forEach(

                track => {


                    peer.addTrack(

                        track,

                        localStream

                    );


                }

            );

    }


    // Receive remote media

    peer.ontrack = (event) => {

        console.log("Remote Stream From :", userId);

        let video = remoteVideos[userId];

        if (!video) {

            video = createRemoteVideo(userId);

            remoteVideos[userId] = video;

        }

        const stream = event.streams[0];

        video.srcObject = stream;

        video.autoplay = true;
        video.playsInline = true;
        video.muted = false;
        video.controls = false;
        video.setAttribute("playsinline", true);
        video.muted = false;

        video.onloadedmetadata = () => {
            video.play().catch(console.error);
        };

    };


    // ICE

    peer.onicecandidate =

        event => {


            if (
                event.candidate
            ) {


                socket.emit(

                    "ice-candidate",

                    {

                        target:
                            userId,

                        candidate:
                            event.candidate

                    }

                );


            }

        };


    // Connection state

    peer.onconnectionstatechange =

        () => {


            if (

                peer.connectionState ===
                "failed" ||

                peer.connectionState ===
                "disconnected" ||

                peer.connectionState ===
                "closed"

            ) {


                removeRemoteVideo(

                    userId

                );


            }

        };


    // Create offer

    if (
        initiator
    ) {


        makeOffer(

            peer,

            userId

        );


    }


    return peer;

}


// ==========================================
// MAKE OFFER
// ==========================================

async function makeOffer(

    peer,

    userId

) {


    try {


        const offer =

            await peer.createOffer();


        await peer.setLocalDescription(

            offer

        );


        socket.emit(

            "offer",

            {

                target:
                    userId,

                offer:
                    offer

            }

        );


    }

    catch (
    error
    ) {


        console.error(

            "Offer error:",

            error

        );


    }

}


// ==========================================
// OFFER
// ==========================================

socket.on(

    "offer",

    async data => {


        const peer =

            createPeerConnection(

                data.sender,

                false

            );


        await peer.setRemoteDescription(

            new RTCSessionDescription(

                data.offer

            )

        );


        const answer =

            await peer.createAnswer();


        await peer.setLocalDescription(

            answer

        );


        socket.emit(

            "answer",

            {

                target:
                    data.sender,

                answer:
                    answer

            }

        );


    }

);


// ==========================================
// ANSWER
// ==========================================

socket.on(

    "answer",

    async data => {


        const peer =
            peers[
            data.sender
            ];


        if (
            !peer
        ) return;


        await peer.setRemoteDescription(

            new RTCSessionDescription(

                data.answer

            )

        );


    }

);


// ==========================================
// ICE
// ==========================================

socket.on(

    "ice-candidate",

    async data => {


        const peer =
            peers[
            data.sender
            ];


        if (
            !peer
        ) return;


        try {


            await peer.addIceCandidate(

                new RTCIceCandidate(

                    data.candidate

                )

            );


        }

        catch (
        error
        ) {


            console.error(
                error
            );


        }

    }

);


// ==========================================
// CREATE REMOTE VIDEO
// ==========================================

function createRemoteVideo(

    userId

) {


    const card =

        document.createElement(

            "div"

        );


    card.className =
        "video-card";


    card.id =
        "video-" +
        userId;


    const video =

        document.createElement(

            "video"

        );


    video.autoplay =
        true;


    video.playsInline =
        true;


    const label =

        document.createElement(

            "div"

        );


    label.className =
        "video-label";


    label.textContent =
        "Participant";


    card.appendChild(
        video
    );


    card.appendChild(
        label
    );


    videoGrid.appendChild(
        card
    );


    return video;

}


// ==========================================
// REMOVE VIDEO
// ==========================================

function removeRemoteVideo(

    userId

) {


    const card =

        document.getElementById(

            "video-" +
            userId

        );


    if (
        card
    ) {


        card.remove();


    }


    if (
        remoteVideos[
        userId
        ]
    ) {


        delete remoteVideos[
            userId
        ];


    }


    if (
        peers[
        userId
        ]
    ) {


        peers[
            userId
        ].close();


        delete peers[
            userId
        ];


    }

}


// ==========================================
// MICROPHONE
// ==========================================

function toggleMic() {


    if (
        !localStream
    ) return;


    micEnabled =
        !micEnabled;


    localStream
        .getAudioTracks()
        .forEach(

            track => {

                track.enabled =
                    micEnabled;

            }

        );


    document
        .getElementById(
            "micBtn"
        )
        .textContent =

        micEnabled
            ? "🎤"
            : "🔇";

}


// ==========================================
// CAMERA
// ==========================================

function toggleCamera() {


    if (
        !localStream
    ) return;


    cameraEnabled =
        !cameraEnabled;


    localStream
        .getVideoTracks()
        .forEach(

            track => {

                track.enabled =
                    cameraEnabled;

            }

        );


    document
        .getElementById(
            "cameraBtn"
        )
        .textContent =

        cameraEnabled
            ? "📹"
            : "🚫";

}


// ==========================================
// SCREEN SHARE
// ==========================================

async function toggleScreenShare() {


    if (
        !isScreenSharing
    ) {


        try {


            screenStream =

                await navigator
                    .mediaDevices
                    .getDisplayMedia(

                        {
                            video:
                                true
                        }

                    );


            const screenTrack =

                screenStream
                    .getVideoTracks()[0];


            Object.values(
                peers
            )
                .forEach(

                    peer => {


                        const sender =

                            peer
                                .getSenders()
                                .find(

                                    s =>

                                        s.track &&
                                        s.track.kind ===
                                        "video"

                                );


                        if (
                            sender
                        ) {


                            sender.replaceTrack(

                                screenTrack

                            );


                        }

                    }

                );


            localVideo.srcObject =
                screenStream;


            isScreenSharing =
                true;


            screenTrack.onended =

                () => {


                    stopScreenShare();


                };


        }

        catch (
        error
        ) {


            console.error(
                error
            );


        }


    }

    else {


        stopScreenShare();


    }

}


// ==========================================
// STOP SCREEN SHARE
// ==========================================

function stopScreenShare() {


    if (
        !screenStream
    ) return;


    const cameraTrack =

        localStream
            .getVideoTracks()[0];


    Object.values(
        peers
    )
        .forEach(

            peer => {


                const sender =

                    peer
                        .getSenders()
                        .find(

                            s =>

                                s.track &&
                                s.track.kind ===
                                "video"

                        );


                if (
                    sender
                ) {


                    sender.replaceTrack(

                        cameraTrack

                    );


                }

            }

        );


    screenStream
        .getTracks()
        .forEach(

            track => {

                track.stop();

            }

        );


    localVideo.srcObject =
        localStream;


    isScreenSharing =
        false;

}


// ==========================================
// CHAT
// ==========================================

function sendChat() {


    const message =

        chatInput
            .value
            .trim();


    if (
        !message
    ) return;


    socket.emit(

        "chat-message",

        message

    );


    chatInput.value =
        "";

}


chatInput.addEventListener(

    "keydown",

    event => {


        if (
            event.key ===
            "Enter"
        ) {


            sendChat();


        }

    }

);


socket.on(

    "chat-message",

    data => {


        const div =

            document.createElement(

                "div"

            );


        div.className =
            "chat-message";


        const strong =

            document.createElement(

                "strong"

            );


        strong.textContent =
            data.name;


        const p =

            document.createElement(

                "p"

            );


        p.textContent =
            data.message;


        div.appendChild(
            strong
        );


        div.appendChild(
            p
        );


        chatMessages.appendChild(
            div
        );


        chatMessages.scrollTop =

            chatMessages.scrollHeight;


    }

);


// ==========================================
// RAISE HAND
// ==========================================

function raiseHand() {


    handRaised =
        !handRaised;


    document
        .getElementById(
            "handBtn"
        )
        .textContent =

        handRaised
            ? "✋✓"
            : "✋";


    socket.emit(

        "raise-hand",

        handRaised

    );

}


socket.on(

    "raise-hand",

    data => {


        if (
            data.status
        ) {


            addSystemMessage(

                `✋ ${data.name} raised their hand.`

            );


        }

    }

);


// ==========================================
// PARTICIPANTS
// ==========================================

socket.on(

    "user-list",

    users => {


        participantsList.innerHTML =
            "";


        onlineCount.textContent =
            users.length;


        users.forEach(

            user => {


                const div =

                    document.createElement(

                        "div"

                    );


                div.className =
                    "participant";


                const avatar =

                    document.createElement(

                        "div"

                    );


                avatar.className =
                    "avatar";


                avatar.textContent =

                    user.name
                        .charAt(0)
                        .toUpperCase();


                const info =

                    document.createElement(

                        "div"

                    );


                info.className =
                    "participant-info";


                const userName =

                    document.createElement(

                        "div"

                    );


                userName.className =
                    "participant-name";


                userName.textContent =
                    user.name;


                const userRole =

                    document.createElement(

                        "div"

                    );


                userRole.className =
                    "participant-role";


                userRole.textContent =

                    user.role ===
                        "teacher"

                        ? "Teacher"

                        : "Student";


                info.appendChild(
                    userName
                );


                info.appendChild(
                    userRole
                );


                const actions =

                    document.createElement(

                        "div"

                    );


                actions.className =
                    "participant-actions";


                if (

                    role ===
                    "teacher" &&

                    user.role ===
                    "student" &&

                    user.socketId !==
                    socket.id

                ) {


                    const muteBtn =

                        document.createElement(

                            "button"

                        );


                    muteBtn.className =
                        "action-btn";


                    muteBtn.textContent =
                        "🔇";


                    muteBtn.onclick =

                        () => {

                            muteUser(

                                user.socketId

                            );

                        };


                    const removeBtn =

                        document.createElement(

                            "button"

                        );


                    removeBtn.className =
                        "action-btn";


                    removeBtn.textContent =
                        "🚪";


                    removeBtn.onclick =

                        () => {

                            removeUser(

                                user.socketId

                            );

                        };


                    actions.appendChild(
                        muteBtn
                    );


                    actions.appendChild(
                        removeBtn
                    );

                }


                div.appendChild(
                    avatar
                );


                div.appendChild(
                    info
                );


                div.appendChild(
                    actions
                );


                participantsList.appendChild(
                    div
                );


            }

        );

    }

);


// ==========================================
// TEACHER MUTE
// ==========================================

function muteUser(
    userId
) {


    socket.emit(

        "teacher-mute-user",

        userId

    );

}


// ==========================================
// TEACHER REMOVE
// ==========================================

function removeUser(
    userId
) {


    if (

        confirm(

            "Remove this student from the meeting?"

        )

    ) {


        socket.emit(

            "teacher-remove-user",

            userId

        );


    }

}


// ==========================================
// FORCE MUTE
// ==========================================

socket.on(

    "force-mute",

    () => {


        if (
            !localStream
        ) return;


        localStream
            .getAudioTracks()
            .forEach(

                track => {

                    track.enabled =
                        false;

                }

            );


        micEnabled =
            false;


        document
            .getElementById(
                "micBtn"
            )
            .textContent =
            "🔇";


        addSystemMessage(

            "🔇 The teacher muted your microphone."

        );

    }

);


// ==========================================
// REMOVED BY TEACHER
// ==========================================

socket.on(

    "removed-by-teacher",

    () => {


        alert(

            "You have been removed from the meeting by the teacher."

        );


        leaveMeeting(
            false
        );


    }

);


// ==========================================
// USER LEFT
// ==========================================

socket.on(

    "user-left",

    userId => {


        removeRemoteVideo(

            userId

        );


    }

);


// ==========================================
// ERROR
// ==========================================

socket.on(

    "join-error",

    data => {


        alert(

            data.message

        );


        window.location.href =
            "index.html";


    }

);


// ==========================================
// SIDE PANEL
// ==========================================

function toggleSidePanel() {


    sidePanel.classList.toggle(
        "show"
    );

}


function toggleChat() {


    sidePanel.classList.add(
        "show"
    );


    showTab(
        "chat"
    );

}


function showTab(
    tab
) {


    const peopleTab =
        document.getElementById(
            "peopleTab"
        );


    const chatTab =
        document.getElementById(
            "chatTab"
        );


    const peopleBtn =
        document.getElementById(
            "peopleTabBtn"
        );


    const chatBtn =
        document.getElementById(
            "chatTabBtn"
        );


    if (
        tab ===
        "people"
    ) {


        peopleTab.classList.remove(
            "hidden"
        );


        chatTab.classList.add(
            "hidden"
        );


        peopleBtn.classList.add(
            "active"
        );


        chatBtn.classList.remove(
            "active"
        );


    }

    else {


        peopleTab.classList.add(
            "hidden"
        );


        chatTab.classList.remove(
            "hidden"
        );


        peopleBtn.classList.remove(
            "active"
        );


        chatBtn.classList.add(
            "active"
        );


    }

}


// ==========================================
// SYSTEM MESSAGE
// ==========================================

function addSystemMessage(
    message
) {


    const div =

        document.createElement(

            "div"

        );


    div.className =
        "chat-message";


    const p =

        document.createElement(

            "p"

        );


    p.textContent =
        message;


    div.appendChild(
        p
    );


    chatMessages.appendChild(
        div
    );


    chatMessages.scrollTop =

        chatMessages.scrollHeight;

}


// ==========================================
// LEAVE MEETING
// ==========================================

function leaveMeeting(

    redirect = true

) {


    if (
        redirect
    ) {


        if (

            !confirm(

                "Are you sure you want to leave?"

            )

        ) {


            return;


        }

    }


    if (
        localStream
    ) {


        localStream
            .getTracks()
            .forEach(

                track => {

                    track.stop();

                }

            );


    }


    Object.values(
        peers
    )
        .forEach(

            peer => {

                peer.close();

            }

        );


    socket.disconnect();


    localStorage.removeItem(
        "meetingName"
    );


    localStorage.removeItem(
        "meetingRole"
    );


    localStorage.removeItem(
        "meetingRoom"
    );


    if (
        redirect
    ) {


        window.location.href =
            "index.html";


    }

}


// ==========================================
// PAGE CLOSE
// ==========================================

window.addEventListener(

    "beforeunload",

    () => {


        if (
            localStream
        ) {


            localStream
                .getTracks()
                .forEach(

                    track => {

                        track.stop();

                    }

                );


        }


        socket.disconnect();


    }

);
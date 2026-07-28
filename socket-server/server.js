const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const app = express();

const server = http.createServer(app);


// ==========================================
// CORS
// ==========================================

app.use(
    cors({
        origin: "*"
    })
);

app.use(
    express.json()
);


// ==========================================
// SOCKET.IO
// ==========================================

const io = new Server(server, {

    cors: {
        origin: "*",
        methods: [
            "GET",
            "POST"
        ]
    }

});


// ==========================================
// SETTINGS
// ==========================================

const PORT =
    process.env.PORT || 10000;


// Maximum students in one room

const MAX_STUDENTS =
    10;


// Store rooms

const rooms =
    new Map();


// ==========================================
// HEALTH CHECK
// ==========================================

app.get(
    "/",
    (req, res) => {

        res.json({

            success: true,

            message:
                "Spoken English Socket.IO server is running.",

            rooms:
                rooms.size

        });

    }
);


// ==========================================
// ROOM INFORMATION
// ==========================================

app.get(
    "/api/room/:roomId",
    (req, res) => {

        const roomId =
            req.params.roomId;

        const room =
            rooms.get(roomId);


        if (!room) {

            return res.json({

                exists: false,

                teacher: false,

                students: 0,

                maxStudents:
                    MAX_STUDENTS

            });

        }


        res.json({

            exists: true,

            teacher:
                room.teacher !== null,

            students:
                room.students.size,

            maxStudents:
                MAX_STUDENTS

        });

    }
);


// ==========================================
// SOCKET CONNECTION
// ==========================================

io.on(
    "connection",
    (socket) => {

        console.log(
            "Connected:",
            socket.id
        );


        // ==================================
        // JOIN ROOM
        // ==================================

        socket.on(
            "join-room",
            (data) => {

                const roomId =
                    String(
                        data.roomId || ""
                    )
                    .trim()
                    .toLowerCase();


                const name =
                    String(
                        data.name || ""
                    )
                    .trim();


                const role =
                    data.role ===
                    "teacher"
                        ? "teacher"
                        : "student";


                if (
                    !roomId ||
                    !name
                ) {

                    socket.emit(
                        "join-error",
                        {
                            message:
                                "Name and Room ID are required."
                        }
                    );

                    return;

                }


                // ==================================
                // CREATE ROOM
                // ==================================

                if (
                    !rooms.has(
                        roomId
                    )
                ) {

                    rooms.set(
                        roomId,
                        {

                            teacher:
                                null,

                            students:
                                new Map()

                        }
                    );

                }


                const room =
                    rooms.get(
                        roomId
                    );


                // ==================================
                // TEACHER CHECK
                // ==================================

                if (
                    role ===
                    "teacher"
                ) {

                    if (
                        room.teacher !==
                        null
                    ) {

                        socket.emit(
                            "join-error",
                            {

                                message:
                                    "A teacher is already in this room."

                            }
                        );

                        return;

                    }


                    room.teacher =
                        socket.id;

                }


                // ==================================
                // STUDENT CHECK
                // ==================================

                if (
                    role ===
                    "student"
                ) {

                    if (
                        room.students.size >=
                        MAX_STUDENTS
                    ) {

                        socket.emit(
                            "join-error",
                            {

                                message:
                                    `This room is full. Maximum ${MAX_STUDENTS} students are allowed.`

                            }
                        );

                        return;

                    }


                    room.students.set(
                        socket.id,
                        {

                            socketId:
                                socket.id,

                            name:
                                name,

                            role:
                                "student"

                        }
                    );

                }


                // ==================================
                // SAVE USER DATA
                // ==================================

                socket.roomId =
                    roomId;

                socket.userName =
                    name;

                socket.userRole =
                    role;


                socket.join(
                    roomId
                );


                // ==================================
                // GET EXISTING USERS
                // ==================================

                const existingUsers =
                    [];


                // Teacher

                if (
                    room.teacher &&
                    room.teacher !==
                    socket.id
                ) {

                    const teacherSocket =
                        io.sockets.sockets.get(
                            room.teacher
                        );


                    if (
                        teacherSocket
                    ) {

                        existingUsers.push({

                            socketId:
                                room.teacher,

                            name:
                                teacherSocket.userName,

                            role:
                                "teacher"

                        });

                    }

                }


                // Students

                room.students.forEach(
                    (student) => {

                        if (
                            student.socketId !==
                            socket.id
                        ) {

                            existingUsers.push(
                                student
                            );

                        }

                    }
                );


                socket.emit(
                    "existing-users",
                    existingUsers
                );


                // ==================================
                // INFORM OTHER USERS
                // ==================================

                socket.to(
                    roomId
                ).emit(
                    "user-joined",
                    {

                        socketId:
                            socket.id,

                        name:
                            name,

                        role:
                            role

                    }
                );


                // ==================================
                // UPDATE PARTICIPANTS
                // ==================================

                sendUserList(
                    roomId
                );


                console.log(

                    `${name} joined ${roomId} as ${role}`

                );

            }
        );


        // ==================================
        // WEBRTC OFFER
        // ==================================

        socket.on(
            "offer",
            (data) => {

                if (
                    !data.target
                ) return;


                io.to(
                    data.target
                ).emit(
                    "offer",
                    {

                        offer:
                            data.offer,

                        sender:
                            socket.id,

                        name:
                            socket.userName

                    }
                );

            }
        );


        // ==================================
        // WEBRTC ANSWER
        // ==================================

        socket.on(
            "answer",
            (data) => {

                if (
                    !data.target
                ) return;


                io.to(
                    data.target
                ).emit(
                    "answer",
                    {

                        answer:
                            data.answer,

                        sender:
                            socket.id

                    }
                );

            }
        );


        // ==================================
        // ICE CANDIDATE
        // ==================================

        socket.on(
            "ice-candidate",
            (data) => {

                if (
                    !data.target
                ) return;


                io.to(
                    data.target
                ).emit(
                    "ice-candidate",
                    {

                        candidate:
                            data.candidate,

                        sender:
                            socket.id

                    }
                );

            }
        );


        // ==================================
        // CHAT
        // ==================================

        socket.on(
            "chat-message",
            (message) => {

                if (
                    !socket.roomId
                ) return;


                const cleanMessage =
                    String(
                        message || ""
                    )
                    .trim()
                    .substring(
                        0,
                        500
                    );


                if (
                    !cleanMessage
                ) return;


                io.to(
                    socket.roomId
                ).emit(
                    "chat-message",
                    {

                        name:
                            socket.userName,

                        message:
                            cleanMessage,

                        senderId:
                            socket.id

                    }
                );

            }
        );


        // ==================================
        // RAISE HAND
        // ==================================

        socket.on(
            "raise-hand",
            (status) => {

                if (
                    !socket.roomId
                ) return;


                io.to(
                    socket.roomId
                ).emit(
                    "raise-hand",
                    {

                        socketId:
                            socket.id,

                        name:
                            socket.userName,

                        status:
                            Boolean(
                                status
                            )

                    }
                );

            }
        );


        // ==================================
        // TEACHER MUTE
        // ==================================

        socket.on(
            "teacher-mute-user",
            (targetId) => {

                if (
                    socket.userRole !==
                    "teacher"
                ) return;


                if (
                    !socket.roomId
                ) return;


                io.to(
                    targetId
                ).emit(
                    "force-mute"
                );

            }
        );


        // ==================================
        // TEACHER REMOVE STUDENT
        // ==================================

        socket.on(
            "teacher-remove-user",
            (targetId) => {

                if (
                    socket.userRole !==
                    "teacher"
                ) return;


                const targetSocket =
                    io.sockets.sockets.get(
                        targetId
                    );


                if (
                    !targetSocket
                ) return;


                if (
                    targetSocket.roomId !==
                    socket.roomId
                ) return;


                targetSocket.emit(
                    "removed-by-teacher"
                );


                targetSocket.disconnect(
                    true
                );

            }
        );


        // ==================================
        // DISCONNECT
        // ==================================

        socket.on(
            "disconnect",
            () => {

                const roomId =
                    socket.roomId;


                if (
                    !roomId
                ) return;


                const room =
                    rooms.get(
                        roomId
                    );


                if (
                    !room
                ) return;


                // Remove teacher

                if (
                    room.teacher ===
                    socket.id
                ) {

                    room.teacher =
                        null;

                }


                // Remove student

                room.students.delete(
                    socket.id
                );


                // Tell others

                socket.to(
                    roomId
                ).emit(
                    "user-left",
                    socket.id
                );


                // Update list

                sendUserList(
                    roomId
                );


                // Delete empty room

                if (

                    room.teacher ===
                    null &&

                    room.students.size ===
                    0

                ) {

                    rooms.delete(
                        roomId
                    );

                }


                console.log(

                    `${socket.userName || "User"} left ${roomId}`

                );

            }
        );

    }
);


// ==========================================
// SEND USER LIST
// ==========================================

function sendUserList(
    roomId
) {

    const room =
        rooms.get(
            roomId
        );


    if (
        !room
    ) return;


    const users =
        [];


    // Teacher

    if (
        room.teacher
    ) {

        const teacherSocket =
            io.sockets.sockets.get(
                room.teacher
            );


        if (
            teacherSocket
        ) {

            users.push({

                socketId:
                    room.teacher,

                name:
                    teacherSocket.userName,

                role:
                    "teacher"

            });

        }

    }


    // Students

    room.students.forEach(
        (student) => {

            users.push(
                student
            );

        }
    );


    io.to(
        roomId
    ).emit(
        "user-list",
        users
    );

}


// ==========================================
// START SERVER
// ==========================================

server.listen(
    PORT,
    "0.0.0.0",
    () => {

        console.log(

            `Socket.IO server running on port ${PORT}`

        );

    }
);
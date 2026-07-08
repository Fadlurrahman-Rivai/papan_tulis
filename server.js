const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);

const configuredOrigins = (process.env.CLIENT_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const PORT = Number(process.env.PORT) || 3000;

function isOriginAllowed(origin) {
    if (!origin) {
        return true;
    }

    if (configuredOrigins.length === 0) {
        return true;
    }

    return configuredOrigins.includes(origin);
}

const io = new Server(server, {
    cors: {
        origin: (origin, callback) => {
            if (isOriginAllowed(origin)) {
                callback(null, true);
                return;
            }

            callback(new Error("CORS origin not allowed"));
        },
        methods: ["GET", "POST"]
    }
});

app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (_, res) => {
    res.status(200).json({
        ok: true,
        onlineUsers
    });
});

let history = [];
let onlineUsers = 0;

io.on("connection", (socket) => {

    console.log("User Connected");

    // Tambah user online
    onlineUsers++;
    io.emit("onlineUsers", onlineUsers);

    // Kirim riwayat gambar ke user baru
    socket.emit("loadHistory", history);

    // User menggambar
    socket.on("draw", (data) => {

        history.push(data);

        socket.broadcast.emit("draw", data);

    });

    // Clear canvas
    socket.on("clearCanvas", () => {

        history = [];

        io.emit("clearCanvas");

    });

    // User keluar
    socket.on("disconnect", () => {

        console.log("User Disconnected");

        onlineUsers--;

        if (onlineUsers < 0) {
            onlineUsers = 0;
        }

        io.emit("onlineUsers", onlineUsers);

    });

});

server.listen(PORT, () => {

    console.log(`Server berjalan di http://localhost:${PORT}`);

});
let socket = null;

const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

const usernameInput = document.getElementById("username");
const colorPicker = document.getElementById("color");
const sizePicker = document.getElementById("size");

let drawing = false;
let lastX = 0;
let lastY = 0;
const lastLabelByUser = new Map();

const savedUsername = (localStorage.getItem("whiteboardUsername") || "").trim();
if (savedUsername) {
    usernameInput.value = savedUsername;
}

function getCurrentUsername() {
    const name = (usernameInput.value || "").trim();
    return name || "Anonim";
}

function saveCurrentUsername() {
    localStorage.setItem("whiteboardUsername", getCurrentUsername());
}

usernameInput.addEventListener("change", saveCurrentUsername);
usernameInput.addEventListener("blur", saveCurrentUsername);
usernameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        saveCurrentUsername();
    }
});

function isLocalHost(hostname) {
    return hostname === "localhost" || hostname === "127.0.0.1";
}

async function resolveSocketServerUrl() {
    const queryParams = new URLSearchParams(window.location.search);
    const querySocketUrl = (queryParams.get("socketUrl") || "").trim();

    if (querySocketUrl) {
        return querySocketUrl;
    }

    try {
        const response = await fetch("/api/config", { cache: "no-store" });

        if (response.ok) {
            const data = await response.json();
            const serverUrl = (data.socketServerUrl || "").trim();

            if (serverUrl) {
                return serverUrl;
            }
        }
    } catch (error) {
        // Ignore config endpoint failures and continue with fallback.
    }

    if (isLocalHost(window.location.hostname)) {
        return window.location.origin;
    }

    return "";
}

function drawLine(x1, y1, x2, y2, color, size) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
}

function drawUserLabel(username, x, y) {
    ctx.save();
    ctx.fillStyle = "rgba(30, 41, 59, 0.85)";
    ctx.font = "12px 'Segoe UI', sans-serif";
    ctx.fillText(username, x + 6, y - 8);
    ctx.restore();
}

function maybeDrawUserLabel(username, x, y, force = false) {
    const key = username || "Anonim";
    const now = Date.now();
    const lastLabelTime = lastLabelByUser.get(key) || 0;

    if (force || now - lastLabelTime > 1200) {
        drawUserLabel(key, x, y);
        lastLabelByUser.set(key, now);
    }
}

function getCanvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top
    };
}

async function initSocket() {
    if (typeof io !== "function") {
        console.warn("Socket.IO client tidak tersedia. Whiteboard berjalan dalam mode lokal.");
        return;
    }

    const serverUrl = await resolveSocketServerUrl();

    if (!serverUrl) {
        console.warn("URL backend realtime belum dikonfigurasi. Gambar hanya lokal.");
        return;
    }

    socket = io(serverUrl, {
        transports: ["websocket", "polling"]
    });

    socket.on("connect_error", () => {
        console.warn("Gagal terhubung ke backend realtime. Periksa SOCKET_SERVER_URL.");
    });

    socket.on("draw", (data) => {
        drawLine(
            data.x1,
            data.y1,
            data.x2,
            data.y2,
            data.color,
            data.size
        );

        maybeDrawUserLabel(data.username || "Anonim", data.x2, data.y2);
    });

    socket.on("loadHistory", (history) => {
        history.forEach((line) => {
            drawLine(
                line.x1,
                line.y1,
                line.x2,
                line.y2,
                line.color,
                line.size
            );
        });
    });

    socket.on("clearCanvas", () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        lastLabelByUser.clear();
    });

    socket.on("onlineUsers", (count) => {
        document.getElementById("onlineCount").innerHTML =
            "🟢 Online : " + count + " User";
    });
}

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight - 120;
}

resizeCanvas();
window.addEventListener("resize", resizeCanvas);

canvas.addEventListener("pointerdown", (event) => {
    drawing = true;
    canvas.setPointerCapture(event.pointerId);

    const point = getCanvasPoint(event);
    lastX = point.x;
    lastY = point.y;

    maybeDrawUserLabel(getCurrentUsername(), lastX, lastY, true);
});

canvas.addEventListener("pointermove", (event) => {
    if (!drawing) return;

    const point = getCanvasPoint(event);
    const x = point.x;
    const y = point.y;
    const username = getCurrentUsername();

    drawLine(
        lastX,
        lastY,
        x,
        y,
        colorPicker.value,
        Number(sizePicker.value)
    );

    maybeDrawUserLabel(username, x, y);

    socket?.emit("draw", {
        x1: lastX,
        y1: lastY,
        x2: x,
        y2: y,
        color: colorPicker.value,
        size: Number(sizePicker.value),
        username
    });

    lastX = x;
    lastY = y;
});

function stopDrawing() {
    drawing = false;
}

canvas.addEventListener("pointerup", stopDrawing);
canvas.addEventListener("pointercancel", stopDrawing);
canvas.addEventListener("pointerleave", stopDrawing);

document.getElementById("clearBtn").addEventListener("click", () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    lastLabelByUser.clear();

    socket?.emit("clearCanvas");
});

initSocket();

document.getElementById("downloadBtn").addEventListener("click", () => {
    const link = document.createElement("a");

    link.download = "whiteboard.png";
    link.href = canvas.toDataURL("image/png");

    link.click();
});

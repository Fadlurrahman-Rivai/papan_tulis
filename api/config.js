module.exports = (req, res) => {
    const socketServerUrl = (process.env.SOCKET_SERVER_URL || "").trim();

    res.status(200).json({
        socketServerUrl
    });
};

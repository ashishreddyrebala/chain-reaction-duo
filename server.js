const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.static("public"));

const ROWS = 9;
const COLS = 6;
const rooms = new Map();
const COLORS = ["#ff525e", "#35a7ff"];

function makeCode() {
  let code;
  do { code = String(Math.floor(100000 + Math.random() * 900000)); }
  while (rooms.has(code));
  return code;
}
function freshBoard() {
  return Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => ({ count: 0, owner: -1 }))
  );
}
function neighbors(r, c) {
  const out = [];
  if (r > 0) out.push([r - 1, c]);
  if (r < ROWS - 1) out.push([r + 1, c]);
  if (c > 0) out.push([r, c - 1]);
  if (c < COLS - 1) out.push([r, c + 1]);
  return out;
}
function capacity(r, c) { return neighbors(r, c).length; }
function countOrbs(board, player) {
  return board.reduce((sum, row) =>
    sum + row.reduce((s, cell) => s + (cell.owner === player ? cell.count : 0), 0), 0);
}
function publicState(room) {
  return {
    code: room.code, rows: ROWS, cols: COLS,
    board: room.board,
    players: room.players.map((p, i) => ({
      name: p ? p.name : `Player ${i + 1}`,
      connected: !!(p && p.socketId),
      color: COLORS[i],
      orbs: countOrbs(room.board, i)
    })),
    currentTurn: room.currentTurn,
    status: room.status,
    winner: room.winner,
    moveNumber: room.moveNumber
  };
}
function broadcast(room) {
  io.to(room.code).emit("state", publicState(room));
}
function startIfReady(room) {
  if (room.players.length === 2 && room.players.every(Boolean)) {
    room.status = "playing";
    room.currentTurn = 0;
  }
}
function applyMove(room, player, r, c) {
  if (room.status !== "playing") return { error: "The game has not started yet." };
  if (room.currentTurn !== player) return { error: "It is not your turn." };
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= ROWS || c < 0 || c >= COLS)
    return { error: "Invalid cell." };

  const cell = room.board[r][c];
  if (cell.owner !== -1 && cell.owner !== player)
    return { error: "You can only place an orb in an empty cell or your own cell." };

  cell.owner = player;
  cell.count += 1;
  room.moveNumber += 1;

  const queue = [[r, c]];
  let safety = 0;
  while (queue.length && safety < 20000) {
    safety++;
    const [cr, cc] = queue.shift();
    const current = room.board[cr][cc];
    if (current.count < capacity(cr, cc)) continue;

    const burstOwner = current.owner;
    current.count -= capacity(cr, cc);
    if (current.count === 0) current.owner = -1;

    for (const [nr, nc] of neighbors(cr, cc)) {
      const target = room.board[nr][nc];
      target.owner = burstOwner;
      target.count += 1;
      if (target.count >= capacity(nr, nc)) queue.push([nr, nc]);
    }
    if (current.count > 0 && current.count >= capacity(cr, cc)) queue.push([cr, cc]);
  }

  // A player is eliminated only after both players have made at least one move.
  if (room.moveNumber >= 2) {
    const alive = [countOrbs(room.board, 0) > 0, countOrbs(room.board, 1) > 0];
    if (alive[0] !== alive[1]) {
      room.status = "finished";
      room.winner = alive[0] ? 0 : 1;
      return { ok: true };
    }
  }
  room.currentTurn = 1 - player;
  return { ok: true };
}

io.on("connection", socket => {
  socket.on("createRoom", ({ name } = {}, callback = () => {}) => {
    const code = makeCode();
    const room = {
      code, board: freshBoard(), players: [
        { socketId: socket.id, name: String(name || "Player 1").slice(0, 18) }, null
      ],
      currentTurn: 0, status: "waiting", winner: null, moveNumber: 0
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    socket.data.player = 0;
    callback({ ok: true, code, player: 0 });
    broadcast(room);
  });

  socket.on("joinRoom", ({ code, name } = {}, callback = () => {}) => {
    code = String(code || "").trim();
    const room = rooms.get(code);
    if (!room) return callback({ ok: false, error: "Room not found. Check the code." });
    if (room.players.length !== 2 || room.players[1] !== null)
      return callback({ ok: false, error: "This room already has two players." });
    room.players[1] = { socketId: socket.id, name: String(name || "Player 2").slice(0, 18) };
    socket.join(code);
    socket.data.roomCode = code;
    socket.data.player = 1;
    startIfReady(room);
    callback({ ok: true, code, player: 1 });
    broadcast(room);
  });

  socket.on("move", ({ row, col } = {}, callback = () => {}) => {
    const room = rooms.get(socket.data.roomCode);
    const player = socket.data.player;
    if (!room || player === undefined) return callback({ ok: false, error: "Join a room first." });
    const result = applyMove(room, player, row, col);
    if (result.error) return callback({ ok: false, error: result.error });
    callback({ ok: true });
    broadcast(room);
  });

  socket.on("rematch", callback => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.status !== "finished") return;
    room.board = freshBoard();
    room.currentTurn = 0;
    room.status = "playing";
    room.winner = null;
    room.moveNumber = 0;
    broadcast(room);
    if (callback) callback({ ok: true });
  });

  socket.on("disconnect", () => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return;
    const p = room.players[socket.data.player];
    if (p && p.socketId === socket.id) p.socketId = null;
    broadcast(room);
    // Keep room briefly so a dropped player can reconnect only by refreshing/rejoining is not supported yet.
    setTimeout(() => {
      const current = rooms.get(room.code);
      if (current && current.players.every(p => !p || !p.socketId)) rooms.delete(room.code);
    }, 10 * 60 * 1000);
  });
});

server.listen(PORT, () => console.log(`Chain Reaction Duo running on port ${PORT}`));

import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { db } from './db.ts';
import { generateId } from './security.ts';

interface AuthedClient {
  ws: WebSocket;
  userId: string;
  studentId: string;
  displayName: string;
  avatarColor: string;
  rooms: Set<string>;
}

const clients = new Set<AuthedClient>();
const roomMembers = new Map<string, Set<AuthedClient>>();

function joinRoom(client: AuthedClient, room: string): void {
  if (!roomMembers.has(room)) {
    roomMembers.set(room, new Set());
  }
  roomMembers.get(room)!.add(client);
  client.rooms.add(room);
}

function leaveRoom(client: AuthedClient, room: string): void {
  const set = roomMembers.get(room);
  if (set) {
    set.delete(client);
    if (set.size === 0) roomMembers.delete(room);
  }
  client.rooms.delete(room);
}

export function broadcastToRoom(room: string, event: string, payload: unknown, exclude?: WebSocket): void {
  const set = roomMembers.get(room);
  if (!set) return;
  const msg = JSON.stringify({ event, payload });
  for (const client of set) {
    if (exclude && client.ws === exclude) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(msg);
    }
  }
}

export function broadcastToUser(userId: string, event: string, payload: unknown): void {
  broadcastToRoom(`user:${userId}`, event, payload);
}

function emitBoxPresence(boxId: string): void {
  const room = `box:${boxId}`;
  const set = roomMembers.get(room);
  const uniqueUsers = new Map<string, { id: string; studentId: string; displayName: string; avatarColor: string }>();
  if (set) {
    for (const c of set) {
      uniqueUsers.set(c.userId, {
        id: c.userId,
        studentId: c.studentId,
        displayName: c.displayName,
        avatarColor: c.avatarColor,
      });
    }
  }
  broadcastToRoom(room, 'presence:update', {
    boxId,
    users: Array.from(uniqueUsers.values()),
  });
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = decodeURIComponent(part.slice(idx + 1).trim());
    out[k] = v;
  }
  return out;
}

export function attachWebSocketHub(server: http.Server): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '/', 'http://localhost');
    if (url.pathname !== '/ws') {
      return;
    }

    const cookies = parseCookies(request.headers.cookie);
    const token = cookies.saathi_session || url.searchParams.get('token') || '';
    if (!token) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    const row = db
      .prepare(
        `SELECT u.id, u.student_id, u.display_name, u.avatar_color
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token = ? AND s.expires_at > ?`
      )
      .get(token, new Date().toISOString()) as any;

    if (!row) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      const client: AuthedClient = {
        ws,
        userId: row.id,
        studentId: row.student_id,
        displayName: row.display_name,
        avatarColor: row.avatar_color,
        rooms: new Set(),
      };
      clients.add(client);
      joinRoom(client, `user:${client.userId}`);

      ws.send(JSON.stringify({ event: 'ws:ready', payload: { userId: client.userId } }));

      ws.on('message', (raw) => {
        try {
          const parsed = JSON.parse(String(raw));
          const { event, payload } = parsed || {};
          if (!event) return;

          if (event === 'room:join') {
            const { roomType, id } = payload || {};
            if (roomType === 'course' && id) {
              const member = db
                .prepare('SELECT 1 FROM course_memberships WHERE course_id = ? AND user_id = ?')
                .get(id, client.userId);
              if (member) joinRoom(client, `course:${id}`);
            } else if (roomType === 'box' && id) {
              const member = db
                .prepare('SELECT 1 FROM shared_box_members WHERE box_id = ? AND user_id = ?')
                .get(id, client.userId);
              if (member) {
                joinRoom(client, `box:${id}`);
                emitBoxPresence(id);
              }
            }
          } else if (event === 'room:leave') {
            const { roomType, id } = payload || {};
            if (roomType && id) {
              leaveRoom(client, `${roomType}:${id}`);
              if (roomType === 'box') emitBoxPresence(id);
            }
          } else if (event === 'cursor:move') {
            const { boxId, x, y } = payload || {};
            if (boxId && client.rooms.has(`box:${boxId}`)) {
              broadcastToRoom(
                `box:${boxId}`,
                'cursor:move',
                {
                  boxId,
                  userId: client.userId,
                  displayName: client.displayName,
                  avatarColor: client.avatarColor,
                  x: Number(x) || 0,
                  y: Number(y) || 0,
                },
                ws
              );
            }
          } else if (event === 'board:upsert') {
            const { boxId, element } = payload || {};
            if (!boxId || !element || !client.rooms.has(`box:${boxId}`)) return;

            const elemId = element.id || generateId('wb');
            const now = new Date().toISOString();
            const existing = db
              .prepare('SELECT id FROM whiteboard_elements WHERE id = ? AND box_id = ?')
              .get(elemId, boxId);

            if (existing) {
              db.prepare(
                `UPDATE whiteboard_elements
                 SET kind = ?, x = ?, y = ?, width = ?, height = ?, title = ?, text = ?, color = ?, meta_json = ?, points_json = ?, updated_by = ?, updated_at = ?
                 WHERE id = ? AND box_id = ?`
              ).run(
                element.kind || 'sticky',
                Number(element.x) || 0,
                Number(element.y) || 0,
                Number(element.width) || 220,
                Number(element.height) || 140,
                String(element.title || '').slice(0, 120),
                String(element.text || '').slice(0, 1200),
                String(element.color || '#F1EEFF'),
                JSON.stringify(element.meta || {}),
                JSON.stringify(element.points || []),
                client.userId,
                now,
                elemId,
                boxId
              );
            } else {
              db.prepare(
                `INSERT INTO whiteboard_elements
                 (id, box_id, kind, x, y, width, height, title, text, color, meta_json, points_json, author_id, updated_by, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
              ).run(
                elemId,
                boxId,
                element.kind || 'sticky',
                Number(element.x) || 0,
                Number(element.y) || 0,
                Number(element.width) || 220,
                Number(element.height) || 140,
                String(element.title || '').slice(0, 120),
                String(element.text || '').slice(0, 1200),
                String(element.color || '#F1EEFF'),
                JSON.stringify(element.meta || { authorName: client.displayName }),
                JSON.stringify(element.points || []),
                client.userId,
                client.userId,
                now
              );
            }

            const saved = {
              id: elemId,
              box_id: boxId,
              kind: element.kind || 'sticky',
              x: Number(element.x) || 0,
              y: Number(element.y) || 0,
              width: Number(element.width) || 220,
              height: Number(element.height) || 140,
              title: String(element.title || '').slice(0, 120),
              text: String(element.text || '').slice(0, 1200),
              color: String(element.color || '#F1EEFF'),
              meta: element.meta || { authorName: client.displayName },
              points: element.points || [],
              updated_by: client.userId,
              updated_at: now,
            };

            broadcastToRoom(`box:${boxId}`, 'board:upsert', { boxId, element: saved });
          } else if (event === 'board:delete') {
            const { boxId, elementId } = payload || {};
            if (!boxId || !elementId || !client.rooms.has(`box:${boxId}`)) return;
            db.prepare('DELETE FROM whiteboard_elements WHERE id = ? AND box_id = ?').run(elementId, boxId);
            broadcastToRoom(`box:${boxId}`, 'board:delete', { boxId, elementId });
          } else if (event === 'shared:typing') {
            const { boxId, isTyping } = payload || {};
            if (boxId && client.rooms.has(`box:${boxId}`)) {
              broadcastToRoom(
                `box:${boxId}`,
                'shared:typing',
                { boxId, userId: client.userId, displayName: client.displayName, isTyping: Boolean(isTyping) },
                ws
              );
            }
          }
        } catch {
          // Ignore malformed client frames
        }
      });

      ws.on('close', () => {
        const joinedBoxes: string[] = [];
        for (const room of [...client.rooms]) {
          if (room.startsWith('box:')) joinedBoxes.push(room.slice(4));
          leaveRoom(client, room);
        }
        clients.delete(client);
        for (const boxId of joinedBoxes) {
          emitBoxPresence(boxId);
        }
      });
    });
  });
}

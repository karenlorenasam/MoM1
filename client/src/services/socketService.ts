import { io, Socket } from 'socket.io-client';

const API_URL = 'http://localhost:5001';

export class SocketService {
  private socket: Socket | null = null;

  public connect(): Socket {
    if (!this.socket) {
      this.socket = io(API_URL);

      this.socket.on('connect', () => {
        console.log('Connected to Socket.IO backend');
      });

      this.socket.on('disconnect', () => {
        console.log('Disconnected from backend');
      });

      this.socket.on('connect_error', (err) => {
        console.error('Socket connection error:', err);
      });
    } else if (!this.socket.connected) {
      this.socket.connect();
    }
    return this.socket;
  }

  public disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  public emit(event: string, data: any) {
    if (this.socket && this.socket.connected) {
      this.socket.emit(event, data);
    } else {
      console.warn(`Socket not connected. Cannot emit event: ${event}`);
    }
  }

  public on(event: string, callback: (...args: any[]) => void) {
    if (this.socket) {
      this.socket.on(event, callback);
    }
  }

  public off(event: string, callback?: (...args: any[]) => void) {
    if (this.socket) {
      if (callback) {
        this.socket.off(event, callback);
      } else {
        this.socket.off(event);
      }
    }
  }

  public isConnected(): boolean {
    return this.socket?.connected || false;
  }
}

export const socketService = new SocketService();

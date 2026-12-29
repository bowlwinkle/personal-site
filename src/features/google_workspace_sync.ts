import { AuthAudience, isAllowed } from './allowlist'

// Types representing the structures returned by Google APIs
export interface GoogleProfile {
  email: string;
  name: string;
  picture: string;
}

export interface TaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  updated: string;
  due?: string;
  listId?: string;
}

export interface CalendarEvent {
  id: string;
  summary: string;
  start: { date?: string; dateTime?: string };
  end: { date?: string; dateTime?: string };
  description?: string;
}

export interface AuthState {
  token: string | null;
  profile: GoogleProfile | null;
  error: string | null;
  isAuthenticated: boolean;
  isValidating: boolean;
}


// Who may sign in is decided by src/features/allowlist.ts (fingerprints from
// build secrets, no addresses in the code).

// Each part of the site asks Google only for what it uses, and keeps its own
// saved sign-in, so signing in to one doesn't sign you in to the other.
const AUDIENCES: Record<
  AuthAudience,
  { scopes: string[]; tokenKey: string; profileKey: string }
> = {
  // /me and /dashboard: Tasks and Calendar
  site: {
    scopes: [
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/tasks',
      'https://www.googleapis.com/auth/calendar.events',
    ],
    tokenKey: 'ag_sync_oauth_token',
    profileKey: 'ag_sync_user_profile',
  },
  // /hunt: only its own hidden app folder in Drive (it can't see any other
  // file) and who you are
  hunt: {
    scopes: [
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/drive.appdata',
    ],
    tokenKey: 'ridgeline_oauth_token',
    profileKey: 'ridgeline_user_profile',
  },
}

export class WorkspaceSyncEngine {
  private clientId: string;
  private audience: AuthAudience;
  private tokenKey: string;
  private profileKey: string;
  private authState: AuthState = {
    token: null,
    profile: null,
    error: null,
    isAuthenticated: false,
    isValidating: false
  };

  private onStateChangeCallback?: (state: AuthState) => void;

  constructor(clientId: string, audience: AuthAudience = 'site') {
    this.clientId = clientId;
    this.audience = audience;
    this.tokenKey = AUDIENCES[audience].tokenKey;
    this.profileKey = AUDIENCES[audience].profileKey;
    this.loadPersistedSession();
  }

  /**
   * Registers a callback listener to notify the SPA UI of state changes (e.g., loading, auth, errors)
   */
  public onStateChange(callback: (state: AuthState) => void): void {
    this.onStateChangeCallback = callback;
    // Initial emission
    callback({ ...this.authState });
  }

  private updateState(updated: Partial<AuthState>): void {
    this.authState = { ...this.authState, ...updated };
    if (this.onStateChangeCallback) {
      this.onStateChangeCallback({ ...this.authState });
    }
  }


  /**
   * Checks localStorage for existing sessions to bootstrap performance
   */
  private loadPersistedSession(): void {
    const token = localStorage.getItem(this.tokenKey);
    const profileJson = localStorage.getItem(this.profileKey);
    if (!token || !profileJson) return;

    let profile: GoogleProfile;
    try {
      profile = JSON.parse(profileJson) as GoogleProfile;
    } catch (e) {
      this.logout();
      return;
    }

    // Re-check the saved account against the allowlist before letting it in
    // (works offline: it's a local hash, no network)
    this.authState = { ...this.authState, isValidating: true };
    isAllowed(profile.email ?? '', this.audience).then(
      (ok) => {
        if (!ok) return this.logout();
        this.updateState({
          token,
          profile,
          error: null,
          isAuthenticated: true,
          isValidating: false,
        });
      },
      () => this.logout()
    );
  }


  /**
   * Triggers the native Google Identity Services Token flow
   */
  public login(): void {
    if (typeof window === 'undefined') return;

    this.updateState({ isValidating: true, error: null });

    try {
      // Ensure the GIS script is loaded
      if (!(window as any).google?.accounts?.oauth2) {
        throw new Error('Google Accounts OAuth2 library is not loaded. Please ensure gsi/client script is in index.html');
      }

      const client = (window as any).google.accounts.oauth2.initTokenClient({
        client_id: this.clientId,
        scope: AUDIENCES[this.audience].scopes.join(' '),
        callback: async (response: any) => {
          if (response.error) {
            this.updateState({ 
              error: `OAuth Error: ${response.error_description || response.error}`, 
              isValidating: false 
            });
            return;
          }

          if (response.access_token) {
            await this.validateAndHydrateUser(response.access_token);
          }
        }
      });

      client.requestAccessToken();
    } catch (error: any) {
      this.updateState({ error: error.message || 'OAuth Initialization Failed', isValidating: false });
    }
  }


  /**
   * Fetches profile metadata and enforces whitelisting before saving tokens or allowing passage
   */
  private async validateAndHydrateUser(token: string): Promise<void> {
    try {
      const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (!response.ok) {
        throw new Error('Failed to verify profile info from Google.');
      }

      const profile: GoogleProfile = await response.json();

      // The allowlist (fingerprints only; see allowlist.ts)
      if (!(await isAllowed(profile.email, this.audience))) {
        throw new Error("Unauthorized. This Google account doesn't have access here.");
      }

      // If validation succeeds, commit session details to browser storage
      localStorage.setItem(this.tokenKey, token);
      localStorage.setItem(this.profileKey, JSON.stringify(profile));

      this.updateState({
        token,
        profile,
        error: null,
        isAuthenticated: true,
        isValidating: false
      });
    } catch (err: any) {
      // Clear out anything saved to protect states
      this.logout();
      this.updateState({
        error: err.message || 'Authentication validation failed',
        isValidating: false
      });
    }
  }


  /**
   * Helper that injects the Authorization header, validates the response, 
   * and automatically logs out if the token has expired (401 Unauthorized)
   */
  private async authenticatedFetch(url: string, options: RequestInit = {}): Promise<Response> {
    if (!this.authState.isAuthenticated || !this.authState.token) {
      throw new Error('Unauthenticated API call attempt.');
    }

    const headers = {
      ...options.headers,
      Authorization: `Bearer ${this.authState.token}`
    };

    const response = await fetch(url, { ...options, headers });

    if (response.status === 401) {
      this.logout();
      this.updateState({ error: 'Your session has expired. Please sign in again.' });
      throw new Error('Session expired. Please sign in again.');
    }

    return response;
  }


  /**
   * Fetches the user's active milestones from Google Tasks
   */
  public async fetchTasks(): Promise<TaskItem[]> {
    try {
      const listsResponse = await this.authenticatedFetch('https://www.googleapis.com/tasks/v1/users/@me/lists');

      if (!listsResponse.ok) throw new Error('Failed to retrieve Google Task lists');
      const listData = await listsResponse.json();
      
      const targetList = listData.items?.find((list: any) => 
        list.title.toLowerCase() === 'master milestones'
      );

      if (!targetList) {
        return await this.fetchTasksFromList('@default');
      }

      return await this.fetchTasksFromList(targetList.id);
    } catch (error: any) {
      console.error('WorkspaceSyncEngine: error fetching Tasks', error);
      throw error;
    }
  }

  private async fetchTasksFromList(listId: string): Promise<TaskItem[]> {
    const response = await this.authenticatedFetch(`https://www.googleapis.com/tasks/v1/lists/${listId}/tasks?showCompleted=true&showHidden=true`);

    if (!response.ok) throw new Error('Failed to download Tasks from the target list');
    const data = await response.json();
    
    return (data.items || []).map((t: any) => ({
      id: t.id,
      title: t.title,
      notes: t.notes,
      status: t.status,
      updated: t.updated,
      due: t.due,
      listId: listId
    }));
  }


  /**
   * Retrieves events from primary calendar, targeting upcoming milestones and travel buffers
   */
  public async fetchUpcomingEvents(maxResults = 30): Promise<CalendarEvent[]> {
    try {
      const nowIso = new Date().toISOString();
      const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${nowIso}&singleEvents=true&orderBy=startTime&maxResults=${maxResults}`;
      
      const response = await this.authenticatedFetch(url);

      if (!response.ok) throw new Error('Failed to retrieve Google Calendar events');
      const data = await response.json();

      return (data.items || []).map((e: any) => ({
        id: e.id,
        summary: e.summary || 'Untitled Event',
        start: e.start,
        end: e.end,
        description: e.description
      }));
    } catch (error: any) {
      console.error('WorkspaceSyncEngine: error fetching Calendar', error);
      throw error;
    }
  }


  /**
   * Updates a task status directly on Google Tasks
   */
  public async updateTaskStatus(listId: string, taskId: string, completed: boolean): Promise<void> {
    const response = await this.authenticatedFetch(`https://www.googleapis.com/tasks/v1/lists/${listId}/tasks/${taskId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        status: completed ? 'completed' : 'needsAction'
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Failed to update task status: ${errText || response.statusText}`);
    }
  }


  /**
   * Deletes a specific calendar event by ID
   */
  public async deleteCalendarEvent(eventId: string): Promise<void> {
    const response = await this.authenticatedFetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${eventId}`, {
      method: 'DELETE'
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Failed to delete calendar event: ${errText || response.statusText}`);
    }
  }


  /**
   * Creates a new task in Google Tasks
   */
  public async createTask(listId: string, title: string, notes?: string, due?: string): Promise<TaskItem> {
    const body: any = { title };
    if (notes) body.notes = notes;
    if (due) {
      const dueIso = new Date(due).toISOString();
      body.due = dueIso;
    }

    const response = await this.authenticatedFetch(`https://www.googleapis.com/tasks/v1/lists/${listId}/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Failed to create task: ${errText || response.statusText}`);
    }

    const data = await response.json();
    return {
      id: data.id,
      title: data.title,
      notes: data.notes,
      status: data.status,
      updated: data.updated,
      due: data.due,
      listId: listId
    };
  }


  /**
   * Creates a new calendar event in the primary calendar
   */
  public async createCalendarEvent(summary: string, startTime: string, endTime: string, description?: string): Promise<CalendarEvent> {
    const body: any = {
      summary,
      start: startTime.includes('T') ? { dateTime: startTime } : { date: startTime },
      end: endTime.includes('T') ? { dateTime: endTime } : { date: endTime }
    };
    if (description) body.description = description;

    const response = await this.authenticatedFetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Failed to create calendar event: ${errText || response.statusText}`);
    }

    const data = await response.json();
    return {
      id: data.id,
      summary: data.summary || 'Untitled Event',
      start: data.start,
      end: data.end,
      description: data.description
    };
  }


  /**
   * Terminate active tokens, remove session footprint from storage, and notify observers
   */
  public logout(): void {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.profileKey);

    this.updateState({
      token: null,
      profile: null,
      error: null,
      isAuthenticated: false,
      isValidating: false
    });
  }
}

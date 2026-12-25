import { api } from '../api/client'

export interface MeetingParticipant {
  user_id: string
  status: string
  full_name: string | null
  email: string | null
}

export interface Meeting {
  id: string
  institution_id: string
  case_id: string | null
  title: string
  description: string | null
  room_name: string | null
  host_id: string | null
  created_by: string | null
  scheduled_start: string
  scheduled_end: string
  starts_at?: string
  ends_at?: string
  location: string | null
  meeting_url?: string | null
  status: string
  is_host: boolean
  participants: MeetingParticipant[]
  created_at: string | null
  updated_at: string | null
}

export interface MeetingJoinResult {
  token: string
  url: string
  room_name: string
  meeting_id: string
  participant_identity: string
  participant_name: string
  is_host: boolean
  expires_at: string
}

export interface CreateMeetingInput {
  title: string
  description?: string | null
  case_id?: string | null
  institution_id?: string | null
  scheduled_start?: string
  scheduled_end?: string
  location?: string | null
  participant_ids?: string[]
  instant?: boolean
}

export const meetingStart = (m: Meeting) => m.scheduled_start || m.starts_at || ''
export const meetingEnd = (m: Meeting) => m.scheduled_end || m.ends_at || ''

export const listMeetings = () => api.get<Meeting[]>('/meetings/')
export const getMeeting = (id: string) => api.get<Meeting>(`/meetings/${id}`)
export const createMeeting = (input: CreateMeetingInput) => api.post<Meeting>('/meetings/', input)
export const joinMeeting = (id: string) => api.post<MeetingJoinResult>(`/meetings/${id}/join`, {})
export const cancelMeeting = (id: string) => api.post<Meeting>(`/meetings/${id}/cancel`, {})

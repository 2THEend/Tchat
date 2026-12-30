/**
 * Calls Domain Service Layer — Phase 1: Core Schema + Immediate Call Requests
 * Interfaces directly with Supabase client and PostgreSQL RPCs.
 */

import { supabase } from '../../lib/supabase';
import { 
  TchatCall, 
  TchatIncomingCall,
  TchatCallerProfile,
  CallServiceResult, 
  CreateCallRequestInput, 
  DEFAULT_IMMEDIATE_CALL_EXPIRATION_SECONDS,
  StartCallSessionResult,
  ConfirmCallConnectionResult,
  RecordCallFailureResult,
  EndCallResult
} from './types';
import { 
  validateCallReason, 
  validateCallMode, 
  isPendingIncomingCallForUser 
} from './validation';
import { emitCallEvent } from './events';

function isPendingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = err.message || '';
  const code = err.code || '';
  return (
    code === '42P01' || // undefined_table
    code === 'PGRST202' || // function not found
    code === 'PGRST204' || // table not found
    msg.includes('schema cache') ||
    msg.includes('calls') ||
    msg.includes('call_sessions') ||
    msg.includes('function create_call_request') ||
    msg.includes('function respond_to_call') ||
    msg.includes('function cancel_call')
  );
}

/**
 * Creates an immediate call request for a 1:1 conversation.
 */
export async function createCallRequest(
  input: CreateCallRequestInput
): Promise<CallServiceResult<TchatCall>> {
  if (!supabase) {
    return { data: null, error: 'Supabase client is not initialized.' };
  }

  // 1. Client-side mode check (Phase 1 strictly immediate)
  const modeValidation = validateCallMode(input.mode || 'immediate');
  if (!modeValidation.isValid) {
    return { data: null, error: modeValidation.error };
  }

  // 2. Client-side reason check
  const reasonValidation = validateCallReason(input.presetReason, input.customReason);
  if (!reasonValidation.isValid) {
    return { data: null, error: reasonValidation.error };
  }

  try {
    const { data, error } = await supabase.rpc('create_call_request', {
      p_conversation_id: input.conversationId,
      p_preset_reason: reasonValidation.cleanPreset,
      p_custom_reason: reasonValidation.cleanCustom,
      p_mode: 'immediate',
    });

    if (error) {
      if (isPendingSchemaError(error)) {
        return { data: null, error: 'Calls service is initializing.', isSchemaPending: true };
      }
      const msg = error.message || '';
      const code = (error as any).code || '';
      if (
        code === '23505' ||
        msg.includes('idx_unique_pending_call_per_conv') ||
        msg.includes('unique_violation') ||
        msg.includes('duplicate key') ||
        msg.includes('already pending')
      ) {
        return { data: null, error: 'A call request is already pending in this conversation.' };
      }
      return { data: null, error: error.message };
    }

    const createdCall = data as TchatCall;
    emitCallEvent('call:requested', createdCall);
    return { data: createdCall };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to request call.';
    return { data: null, error: message };
  }
}

/**
 * Responds to a pending call request (Accept or Decline).
 */
export async function respondToCall(
  callId: string,
  response: 'accept' | 'decline'
): Promise<CallServiceResult<TchatCall>> {
  if (!supabase) {
    return { data: null, error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('respond_to_call', {
      p_call_id: callId,
      p_response: response,
    });

    if (error) {
      if (isPendingSchemaError(error)) {
        return { data: null, error: 'Calls service is initializing.', isSchemaPending: true };
      }
      return { data: null, error: error.message };
    }

    const updatedCall = data as TchatCall;
    if (response === 'accept') {
      emitCallEvent('call:accepted', updatedCall);
    } else {
      emitCallEvent('call:declined', updatedCall);
    }

    return { data: updatedCall };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to respond to call.';
    return { data: null, error: message };
  }
}

/**
 * Cancels a pending call request by the initiator.
 */
export async function cancelCall(
  callId: string
): Promise<CallServiceResult<TchatCall>> {
  if (!supabase) {
    return { data: null, error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('cancel_call', {
      p_call_id: callId,
    });

    if (error) {
      if (isPendingSchemaError(error)) {
        return { data: null, error: 'Calls service is initializing.', isSchemaPending: true };
      }
      return { data: null, error: error.message };
    }

    const cancelledCall = data as TchatCall;
    emitCallEvent('call:cancelled', cancelledCall);
    return { data: cancelledCall };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to cancel call.';
    return { data: null, error: message };
  }
}

/**
 * Retrieves the currently active or pending call for a conversation, if any.
 */
export async function getActiveCallForConversation(
  conversationId: string
): Promise<CallServiceResult<TchatCall | null>> {
  if (!supabase) {
    return { data: null, error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('get_active_call_for_conversation', {
      p_conversation_id: conversationId,
    });

    if (error) {
      if (isPendingSchemaError(error)) {
        return { data: null, error: null, isSchemaPending: true };
      }
      return { data: null, error: error.message };
    }

    return { data: (data as TchatCall) || null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch active call.';
    return { data: null, error: message };
  }
}

/**
 * Retrieves past calls for a 1:1 conversation.
 */
export async function getConversationCalls(
  conversationId: string,
  limit = 20
): Promise<CallServiceResult<TchatCall[]>> {
  if (!supabase) {
    return { data: [], error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('get_conversation_calls', {
      p_conversation_id: conversationId,
      p_limit: limit,
    });

    if (error) {
      if (isPendingSchemaError(error)) {
        return { data: [], error: null, isSchemaPending: true };
      }
      return { data: [], error: error.message };
    }

    return { data: (data as TchatCall[]) || [] };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch conversation calls.';
    return { data: [], error: message };
  }
}

/**
 * Starts a technical call session for an accepted call.
 * Reverts/updates status to 'connecting' and records the attempt.
 */
export async function startCallSession(
  callId: string
): Promise<CallServiceResult<StartCallSessionResult>> {
  if (!supabase) {
    return { data: null, error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('start_call_session', {
      p_call_id: callId,
    });

    if (error) {
      if (isPendingSchemaError(error)) {
        return { data: null, error: 'Calls service is initializing.', isSchemaPending: true };
      }
      return { data: null, error: error.message };
    }

    return { data: data as StartCallSessionResult };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to start call session.';
    return { data: null, error: message };
  }
}

/**
 * Confirms that the WebRTC peer connection has successfully connected.
 * Authoritatively transitions the durable call and session to 'connected'.
 */
export async function confirmCallConnection(
  callId: string,
  sessionId: string
): Promise<CallServiceResult<ConfirmCallConnectionResult>> {
  if (!supabase) {
    return { data: null, error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('confirm_call_connection', {
      p_call_id: callId,
      p_session_id: sessionId,
    });

    if (error) {
      if (isPendingSchemaError(error)) {
        return { data: null, error: 'Calls service is initializing.', isSchemaPending: true };
      }
      return { data: null, error: error.message };
    }

    return { data: data as ConfirmCallConnectionResult };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to confirm call connection.';
    return { data: null, error: message };
  }
}

/**
 * Records a technical WebRTC session failure.
 * Invariant: Reverts durable call status from 'connecting' back to 'accepted'
 * without terminally destroying the durable call agreement.
 */
export async function recordCallSessionFailure(
  callId: string,
  sessionId: string,
  reason: 'failed' | 'network_error' | 'abandoned' = 'failed'
): Promise<CallServiceResult<RecordCallFailureResult>> {
  if (!supabase) {
    return { data: null, error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('record_call_session_failure', {
      p_call_id: callId,
      p_session_id: sessionId,
      p_reason: reason,
    });

    if (error) {
      if (isPendingSchemaError(error)) {
        return { data: null, error: 'Calls service is initializing.', isSchemaPending: true };
      }
      return { data: null, error: error.message };
    }

    return { data: data as RecordCallFailureResult };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to record session failure.';
    return { data: null, error: message };
  }
}

/**
 * Ends a call session and marks the durable call as 'ended'.
 */
export async function endCallSession(
  callId: string,
  sessionId?: string
): Promise<CallServiceResult<EndCallResult>> {
  if (!supabase) {
    return { data: null, error: 'Supabase client is not initialized.' };
  }

  try {
    const { data, error } = await supabase.rpc('end_call_session', {
      p_call_id: callId,
      p_session_id: sessionId || null,
    });

    if (error) {
      if (isPendingSchemaError(error)) {
        return { data: null, error: 'Calls service is initializing.', isSchemaPending: true };
      }
      return { data: null, error: error.message };
    }

    return { data: data as EndCallResult };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to end call session.';
    return { data: null, error: message };
  }
}

/**
 * Resolves the current authoritative pending incoming call for the authenticated user,
 * enriched with the caller's profile.
 * Executes server-side lazy expiration checks via get_active_call_for_conversation
 * so expired pending calls are never returned as active prompts.
 */
export async function getPendingIncomingCallForUser(
  userId: string
): Promise<CallServiceResult<TchatIncomingCall | null>> {
  if (!supabase) {
    return { data: null, error: 'Supabase client is not initialized.' };
  }

  if (!userId) {
    return { data: null, error: 'Invalid user identifier.' };
  }

  try {
    const { data: pendingRows, error: queryError } = await supabase
      .from('calls')
      .select('*')
      .eq('recipient_id', userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(5);

    if (queryError) {
      if (isPendingSchemaError(queryError)) {
        return { data: null, error: null, isSchemaPending: true };
      }
      return { data: null, error: queryError.message };
    }

    if (!pendingRows || pendingRows.length === 0) {
      return { data: null };
    }

    for (const row of pendingRows as TchatCall[]) {
      // Authoritatively evaluate via get_active_call_for_conversation, which
      // transitions expired pending calls to 'expired' in PostgreSQL.
      const activeRes = await getActiveCallForConversation(row.conversation_id);
      const authoritativeCall = activeRes.data;

      if (authoritativeCall && isPendingIncomingCallForUser(authoritativeCall, userId)) {
        let callerProfile: TchatCallerProfile | null = null;
        const { data: profileRow } = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url')
          .eq('id', authoritativeCall.initiator_id)
          .maybeSingle();

        if (profileRow) {
          callerProfile = {
            id: profileRow.id,
            username: profileRow.username,
            display_name: profileRow.display_name,
            avatar_url: profileRow.avatar_url,
          };
        }

        return {
          data: {
            ...authoritativeCall,
            caller_profile: callerProfile,
          },
        };
      }
    }

    return { data: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch pending incoming call.';
    return { data: null, error: message };
  }
}

/**
 * Resolves any ongoing active call (accepted, connecting, or connected) where the user
 * is either the initiator or recipient, enriched with the partner's profile.
 */
export async function getActiveOngoingCallForUser(
  userId: string
): Promise<CallServiceResult<TchatIncomingCall | null>> {
  if (!supabase) {
    return { data: null, error: 'Supabase client is not initialized.' };
  }

  if (!userId) {
    return { data: null, error: 'Invalid user identifier.' };
  }

  try {
    const { data: rows, error: queryError } = await supabase
      .from('calls')
      .select('*')
      .or(`initiator_id.eq.${userId},recipient_id.eq.${userId}`)
      .in('status', ['accepted', 'connecting', 'connected'])
      .order('updated_at', { ascending: false })
      .limit(3);

    if (queryError) {
      if (isPendingSchemaError(queryError)) {
        return { data: null, error: null, isSchemaPending: true };
      }
      return { data: null, error: queryError.message };
    }

    if (!rows || rows.length === 0) {
      return { data: null };
    }

    const row = rows[0] as TchatCall;
    const partnerId = row.initiator_id === userId ? row.recipient_id : row.initiator_id;

    let partnerProfile: TchatCallerProfile | null = null;
    const { data: profileRow } = await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url')
      .eq('id', partnerId)
      .maybeSingle();

    if (profileRow) {
      partnerProfile = {
        id: profileRow.id,
        username: profileRow.username,
        display_name: profileRow.display_name,
        avatar_url: profileRow.avatar_url,
      };
    }

    return {
      data: {
        ...row,
        caller_profile: partnerProfile,
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch active call.';
    return { data: null, error: message };
  }
}



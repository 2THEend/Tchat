import { supabase } from '../../lib/supabase';
import { MediaCategory } from '../media/types';

export type LibraryFilter = 'all' | 'visual' | 'audio' | 'file';
export type LibrarySourceKind = 'dm' | 'group' | 'circle';

export interface LibraryItem {
  id: string;
  storage_path: string;
  media_type: MediaCategory;
  mime_type: string | null;
  file_size_bytes: number | null;
  original_filename: string | null;
  allow_recipient_save: boolean;
  is_saved: boolean;
  saved_at: string;
  saved_by_id: string | null;
  uploader_id: string;
  uploader_name: string;
  uploader_username: string;
  source_kind: LibrarySourceKind;
  source_id: string;
  group_id: string | null;
  source_name: string;
  parent_group_name: string | null;
  created_at: string;
}

export interface LibraryServiceResult<T> {
  data?: T;
  error?: string;
}

export async function getMyLibraryItems(
  filter: LibraryFilter = 'all',
  limit = 120
): Promise<LibraryServiceResult<LibraryItem[]>> {
  if (!supabase) {
    return { data: [], error: 'Supabase client is not initialized.' };
  }

  try {
    const pMediaType = filter === 'all' ? null : filter;
    const { data, error } = await supabase.rpc('get_my_library_items', {
      p_media_type: pMediaType,
      p_limit: limit,
    });

    if (error) {
      return { data: [], error: error.message };
    }

    const items: LibraryItem[] = (data || []).map((row: any) => ({
      id: row.id,
      storage_path: row.storage_path,
      media_type: row.media_type as MediaCategory,
      mime_type: row.mime_type || null,
      file_size_bytes: row.file_size_bytes ? Number(row.file_size_bytes) : null,
      original_filename: row.original_filename || null,
      allow_recipient_save: row.allow_recipient_save !== false,
      is_saved: Boolean(row.is_saved),
      saved_at: row.saved_at,
      saved_by_id: row.saved_by_id || null,
      uploader_id: row.uploader_id,
      uploader_name: row.uploader_name || 'Member',
      uploader_username: row.uploader_username || '',
      source_kind: (row.source_kind || 'dm') as LibrarySourceKind,
      source_id: row.source_id,
      group_id: row.group_id || null,
      source_name: row.source_name || 'Chat',
      parent_group_name: row.parent_group_name || null,
      created_at: row.created_at,
    }));

    return { data: items };
  } catch (err: any) {
    return { data: [], error: err?.message || 'Failed to load library.' };
  }
}

export async function getMyLibraryCount(): Promise<number> {
  if (!supabase) return 0;
  try {
    const { data, error } = await supabase.rpc('get_my_library_count');
    if (error) return 0;
    return Number(data || 0);
  } catch {
    return 0;
  }
}

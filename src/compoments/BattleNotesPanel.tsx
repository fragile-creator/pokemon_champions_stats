import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  EyeOff,
  Globe,
  Lock,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { BattleRule, PokemonStat } from '../models/PokemonStat';
import {
  canDeleteBattleNote,
  canEditBattleNote,
  validateBattleNoteInput,
  type BattleNote,
} from '../rules/battleNoteRules';
import {
  BattleNoteRepository,
  formatFirestoreError,
} from '../services/BattleNoteRepository';

interface BattleNotesPanelProps {
  pokemon: PokemonStat;
  rule: BattleRule;
  currentUid: string | null;
  currentUserName: string;
}

export function BattleNotesPanel({
  pokemon,
  rule,
  currentUid,
  currentUserName,
}: BattleNotesPanelProps) {
  const [notes, setNotes] = useState<BattleNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    try {
      const list = await BattleNoteRepository.fetchForPokemon(
        pokemon.name,
        rule,
        currentUid
      );
      setNotes(list);
    } catch (err) {
      setFeedback({ type: 'error', text: formatFirestoreError(err) });
    } finally {
      setLoading(false);
    }
  }, [pokemon.name, rule, currentUid]);

  useEffect(() => {
    setEditingNoteId(null);
    setTitle('');
    setContent('');
    setIsPublic(true);
    setFeedback(null);
    void loadNotes();
  }, [loadNotes]);

  const myNotes = useMemo(
    () => (currentUid ? notes.filter((n) => n.ownerId === currentUid) : []),
    [notes, currentUid]
  );

  const otherPublicNotes = useMemo(
    () => notes.filter((n) => n.ownerId !== currentUid),
    [notes, currentUid]
  );

  const resetForm = () => {
    setEditingNoteId(null);
    setTitle('');
    setContent('');
    setIsPublic(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!currentUid) {
      setFeedback({
        type: 'error',
        text: '로그인한 트레이너만 배틀 메모를 저장할 수 있습니다.',
      });
      return;
    }

    const check = validateBattleNoteInput(
      { title, content, isPublic },
      myNotes,
      editingNoteId ?? undefined
    );
    if (!check.valid) {
      setFeedback({ type: 'error', text: check.message ?? '입력값을 확인해 주세요.' });
      return;
    }

    setSubmitting(true);
    try {
      if (editingNoteId) {
        const target = notes.find((n) => n.id === editingNoteId);
        if (target) {
          const editCheck = canEditBattleNote(target, currentUid);
          if (!editCheck.valid) {
            setFeedback({ type: 'error', text: editCheck.message ?? '' });
            return;
          }
        }
        await BattleNoteRepository.update(editingNoteId, {
          title,
          content,
          isPublic,
        });
        setFeedback({ type: 'success', text: '배틀 메모가 수정되었습니다.' });
      } else {
        await BattleNoteRepository.create({
          ownerId: currentUid,
          ownerName: currentUserName || '트레이너',
          pokemonName: pokemon.name,
          pokemonKoName: pokemon.koreanName,
          rule,
          input: { title, content, isPublic },
        });
        setFeedback({ type: 'success', text: '새 배틀 메모가 저장되었습니다.' });
      }

      resetForm();
      await loadNotes();
    } catch (err) {
      setFeedback({ type: 'error', text: formatFirestoreError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (note: BattleNote) => {
    setFeedback(null);
    const check = canEditBattleNote(note, currentUid);
    if (!check.valid) {
      setFeedback({ type: 'error', text: check.message ?? '' });
      return;
    }
    setEditingNoteId(note.id);
    setTitle(note.title);
    setContent(note.content);
    setIsPublic(note.isPublic);
  };

  const handleToggleLock = async (note: BattleNote) => {
    setFeedback(null);
    if (!currentUid || note.ownerId !== currentUid) {
      setFeedback({
        type: 'error',
        text: '본인 메모만 확정 상태를 변경할 수 있습니다.',
      });
      return;
    }

    const nextStatus = note.status === 'confirmed' ? 'draft' : 'confirmed';
    setSubmitting(true);
    try {
      await BattleNoteRepository.updateStatus(note.id, nextStatus);
      if (editingNoteId === note.id && nextStatus === 'confirmed') {
        resetForm();
      }
      setFeedback({
        type: 'success',
        text:
          nextStatus === 'confirmed'
            ? '메모를 확정(잠금)했습니다. 잠금 해제 전까지 수정·삭제가 제한됩니다.'
            : '확정 잠금을 해제했습니다. 이제 수정·삭제할 수 있습니다.',
      });
      await loadNotes();
    } catch (err) {
      setFeedback({ type: 'error', text: formatFirestoreError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (note: BattleNote) => {
    setFeedback(null);
    const check = canDeleteBattleNote(note, currentUid);
    if (!check.valid) {
      setFeedback({ type: 'error', text: check.message ?? '' });
      return;
    }

    setSubmitting(true);
    try {
      await BattleNoteRepository.remove(note.id);
      if (editingNoteId === note.id) resetForm();
      setFeedback({ type: 'success', text: '배틀 메모가 삭제되었습니다.' });
      await loadNotes();
    } catch (err) {
      setFeedback({ type: 'error', text: formatFirestoreError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRulesVerify = async (targetNoteId?: string) => {
    setFeedback(null);
    try {
      await BattleNoteRepository.testUnauthorizedWrite(targetNoteId);
      setFeedback({
        type: 'error',
        text: '주의: 허용되지 않아야 할 요청이 통과되었습니다. Security Rules를 확인하세요.',
      });
    } catch (err) {
      setFeedback({
        type: 'success',
        text: `권한 차단 확인 완료 → ${formatFirestoreError(err)}`,
      });
    }
  };

  return (
    <section className="db-panel notes-panel">
      <div className="db-panel-header">
        <h3>
          {pokemon.koreanName} 배틀 메모장 ({rule === 'single' ? '싱글' : '더블'} · {notes.length}건)
        </h3>
        <span className="db-panel-sub">Firebase Firestore 연동</span>
      </div>

      <div className="notes-body">
        {feedback && (
          <div
            className={`notes-alert ${
              feedback.type === 'error'
                ? 'notes-alert--error'
                : 'notes-alert--success'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* 입력 폼 (로그인 상태 구분) */}
        {currentUid ? (
          <form className="notes-form" onSubmit={handleSubmit}>
            <div className="notes-form-row">
              <input
                type="text"
                className="notes-input"
                placeholder="샘플·메모 제목 (2~40자, 예: H252 C252 돌격조끼)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={submitting}
              />
              <label className="notes-checkbox">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  disabled={submitting}
                />
                <span>다른 트레이너에게 공개</span>
              </label>
            </div>

            <textarea
              className="notes-textarea"
              rows={3}
              placeholder="노력치 분배, 대응 포켓몬, 운영 메모를 적어주세요 (5~300자)..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              disabled={submitting}
            />

            <div className="notes-form-actions">
              <button
                type="submit"
                className="btn btn-sm btn-primary"
                disabled={submitting}
              >
                <Plus size={14} />
                {editingNoteId ? '수정 저장' : '메모 등록'}
              </button>
              {editingNoteId && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={resetForm}
                  disabled={submitting}
                >
                  수정 취소
                </button>
              )}
            </div>
          </form>
        ) : (
          <div className="notes-guest-box">
            <span>
              상단에서 로그인하면 <strong>{pokemon.koreanName}</strong>의 나만의 배틀 메모를 등록·수정·삭제할 수 있습니다. (공개 메모는 비로그인 상태에서도 조회 가능)
            </span>
          </div>
        )}

        {/* 메모 목록 */}
        {loading ? (
          <div className="notes-empty">배틀 메모를 불러오는 중입니다...</div>
        ) : notes.length === 0 ? (
          <div className="notes-empty">
            아직 등록된 배틀 메모가 없습니다. 첫 번째 샘플 메모를 남겨보세요.
          </div>
        ) : (
          <ul className="notes-list">
            {notes.map((note) => {
              const isMine = currentUid === note.ownerId;
              const isLocked = note.status === 'confirmed';

              return (
                <li
                  key={note.id}
                  className={`note-card ${isMine ? 'note-card--mine' : ''}`}
                >
                  <div className="note-card-top">
                    <div className="note-title-wrap">
                      <strong className="note-title">{note.title}</strong>
                      <span
                        className={`note-badge ${
                          isLocked
                            ? 'note-badge--locked'
                            : 'note-badge--draft'
                        }`}
                      >
                        {isLocked ? '확정(잠금)' : '작성중'}
                      </span>
                      <span className="note-badge note-badge--scope">
                        {note.isPublic ? (
                          <>
                            <Globe size={11} /> 공개
                          </>
                        ) : (
                          <>
                            <EyeOff size={11} /> 비공개
                          </>
                        )}
                      </span>
                    </div>

                    <span className="note-author">
                      작성자: {note.ownerName} {isMine ? '(나)' : ''}
                    </span>
                  </div>

                  <p className="note-content">{note.content}</p>

                  {isMine && (
                    <div className="note-actions">
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={submitting}
                        onClick={() => handleToggleLock(note)}
                      >
                        {isLocked ? <Unlock size={13} /> : <Lock size={13} />}
                        {isLocked ? '잠금 해제' : '확정(잠금)'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={submitting}
                        onClick={() => handleStartEdit(note)}
                      >
                        <Pencil size={13} /> 수정
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={submitting}
                        onClick={() => handleDelete(note)}
                      >
                        <Trash2 size={13} /> 삭제
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {/* Security Rules 실제 거절 확인용 접이식 도구 (시연·보고서 캡처용) */}
        <details className="rules-verify-box">
          <summary>
            <ShieldAlert size={13} /> Firebase Security Rules 권한 거절 검증 도구
          </summary>
          <div className="rules-verify-actions">
            {!currentUid && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void handleRulesVerify()}
              >
                비로그인 쓰기 요청 테스트 (거절 확인)
              </button>
            )}
            {otherPublicNotes.length > 0 && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void handleRulesVerify(otherPublicNotes[0].id)}
              >
                다른 사용자 공개 메모 수정 시도 (거절 확인)
              </button>
            )}
            {currentUid && otherPublicNotes.length === 0 && (
              <span className="notes-empty-inline">
                다른 계정이 작성한 공개 메모가 있으면 타인 수정 거절을 바로 테스트할 수 있습니다.
              </span>
            )}
          </div>
        </details>
      </div>
    </section>
  );
}
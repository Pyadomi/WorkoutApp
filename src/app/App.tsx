import { useState, useEffect } from 'react';
import { Auth } from './components/Auth';
import { supabase, getCurrentUser, signOut } from './supabaseClient';
import { Icons } from './components/Icons';
import { User, Cycle, Session, Post, SetData } from './types';
import { PRESET_TEMPLATES } from './presets';
import { toast, Toaster } from 'sonner';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('hoje');

  // Estados do app
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [activeCycleId, setActiveCycleId] = useState<string>('');
  const [currentWeek, setCurrentWeek] = useState(1);
  const [currentDayId, setCurrentDayId] = useState('');
  const [sessions, setSessions] = useState<Record<string, Session>>({});
  const [posts, setPosts] = useState<Post[]>([]);
  const [workoutPhoto, setWorkoutPhoto] = useState('');

  // Verificar autenticação ao carregar
  useEffect(() => {
    checkUser();

    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (session?.user) {
          await loadUserProfile(session.user.id);
        } else {
          setUser(null);
        }
      }
    );

    return () => {
      authListener?.subscription.unsubscribe();
    };
  }, []);

  // Inicializar currentDayId quando o ciclo mudar
  useEffect(() => {
    const active = cycles.find((c) => c.id === activeCycleId);
    if (active && active.days.length > 0 && !currentDayId) {
      setCurrentDayId(active.days[0].id);
    }
  }, [activeCycleId, cycles]);

  const checkUser = async () => {
    try {
      const authUser = await getCurrentUser();
      if (authUser) {
        await loadUserProfile(authUser.id);
      }
    } catch (error) {
      console.error('Error checking user:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadUserProfile = async (userId: string) => {
    try {
      const { data: profile, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        // Se o perfil não existir, criar um
        const authUser = await getCurrentUser();
        if (authUser) {
          const newProfile = {
            id: authUser.id,
            email: authUser.email || '',
            name: authUser.user_metadata?.name || 'Guerreiro da Força',
            username: authUser.user_metadata?.username || `user_${authUser.id.slice(0, 8)}`,
            bio: 'Foco constante e progressão contínua. ⚔️',
          };

          const { data: created, error: createError } = await supabase
            .from('users')
            .insert([newProfile])
            .select()
            .single();

          if (createError) throw createError;
          setUser(created as User);
          await loadUserData(authUser.id);
        }
        return;
      }

      setUser(profile as User);
      await loadUserData(userId);
    } catch (error) {
      console.error('Error loading profile:', error);
      toast.error('Erro ao carregar perfil. Configure o banco de dados!');
    }
  };

  const loadUserData = async (userId: string) => {
    try {
      const { data: userCycles, error: cyclesError } = await supabase
        .from('cycles')
        .select('*')
        .eq('user_id', userId);

      if (cyclesError) {
        console.error('Cycles error:', cyclesError);
        toast.error('Execute o script SQL no Supabase!');
        return;
      }

      if (!userCycles || userCycles.length === 0) {
        const presetsWithUserId = PRESET_TEMPLATES.map((preset) => ({
          ...preset,
          user_id: userId,
        }));

        const { data: newCycles, error: insertError } = await supabase
          .from('cycles')
          .insert(presetsWithUserId)
          .select();

        if (insertError) {
          console.error('Insert error:', insertError);
          return;
        }

        setCycles(newCycles as Cycle[]);
        setActiveCycleId(newCycles[0].id);
      } else {
        setCycles(userCycles as Cycle[]);
        setActiveCycleId(userCycles[0].id);
      }

      const { data: userSessions } = await supabase
        .from('sessions')
        .select('*')
        .eq('user_id', userId);

      const sessionsMap: Record<string, Session> = {};
      userSessions?.forEach((session) => {
        const key = `${session.cycle_id}_w${session.week}_d${session.day_id}`;
        sessionsMap[key] = session as Session;
      });
      setSessions(sessionsMap);

      const { data: feedPosts } = await supabase
        .from('posts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20);

      setPosts((feedPosts as Post[]) || []);
    } catch (error) {
      console.error('Error loading user data:', error);
    }
  };

  const handleAuthSuccess = async () => {
    const authUser = await getCurrentUser();
    if (authUser) {
      await loadUserProfile(authUser.id);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    setUser(null);
    setCycles([]);
    setSessions({});
    setPosts([]);
  };

  const activeCycle = cycles.find((c) => c.id === activeCycleId) || cycles[0];
  const currentDay = activeCycle?.days.find((d) => d.id === currentDayId) || activeCycle?.days[0];
  const sessionKey = `${activeCycleId}_w${currentWeek}_d${currentDay?.id}`;
  const currentSession = sessions[sessionKey] || {
    completed: false,
    date: '',
    notes: '',
    sets_data: {},
  } as Session;

  // Funções de treino
  const handleSetChange = (exId: string, setIdx: number, field: 'weight' | 'reps', value: string) => {
    const newSessions = { ...sessions };
    if (!newSessions[sessionKey]) {
      newSessions[sessionKey] = {
        cycle_id: activeCycleId,
        day_id: currentDay?.id || '',
        week: currentWeek,
        completed: false,
        date: '',
        notes: '',
        sets_data: {},
        user_id: user?.id || '',
      };
    }

    if (!newSessions[sessionKey].sets_data[exId]) {
      newSessions[sessionKey].sets_data[exId] = [];
    }

    const sets = [...newSessions[sessionKey].sets_data[exId]];
    while (sets.length <= setIdx) {
      sets.push({ weight: '', reps: '' });
    }

    sets[setIdx] = { ...sets[setIdx], [field]: value };
    newSessions[sessionKey].sets_data[exId] = sets;
    setSessions(newSessions);
  };

  const adjustSetValue = (exId: string, setIdx: number, field: 'weight' | 'reps', increment: boolean) => {
    const current = currentSession.sets_data[exId]?.[setIdx]?.[field];
    const numValue = parseFloat(current) || (field === 'weight' ? 50 : 10);
    const step = field === 'weight' ? 2 : 1;
    const newValue = increment ? numValue + step : Math.max(0, numValue - step);
    handleSetChange(exId, setIdx, field, newValue.toString());
  };

  const completeWorkout = async () => {
    if (!user) return;

    const newStatus = !currentSession.completed;
    const newSession = {
      ...currentSession,
      completed: newStatus,
      date: newStatus ? new Date().toLocaleDateString('pt-PT') : '',
      cycle_id: activeCycleId,
      day_id: currentDay?.id || '',
      week: currentWeek,
      user_id: user.id,
    };

    // Salvar no Supabase
    try {
      if (currentSession.id) {
        await supabase.from('sessions').update(newSession).eq('id', currentSession.id);
      } else {
        const { data } = await supabase.from('sessions').insert([newSession]).select().single();
        if (data) newSession.id = data.id;
      }

      setSessions({ ...sessions, [sessionKey]: newSession });

      if (newStatus) {
        // Criar post no feed
        const newPost = {
          user_id: user.id,
          user_avatar: user.avatar || '',
          user_name: user.name,
          user_tag: `@${user.username}`,
          date: 'Agora',
          workout_name: `${currentDay?.name} (Semana ${currentWeek})`,
          caption: currentSession.notes || 'Mais uma sessão finalizada! 🔥',
          photo: workoutPhoto || '',
          likes: 0,
          has_liked: false,
          comments: [],
        };

        await supabase.from('posts').insert([newPost]);
        await loadUserData(user.id);
        setWorkoutPhoto('');
        toast.success('Treino registado e publicado!');
        setActiveTab('feed');
      } else {
        toast.success('Treino reaberto');
      }
    } catch (error) {
      console.error('Error saving workout:', error);
      toast.error('Erro ao salvar treino');
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setWorkoutPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const getProgress = () => {
    if (!activeCycle) return { percent: 0, done: 0, total: 0 };
    const total = activeCycle.weeks * activeCycle.days.length;
    let done = 0;
    for (let w = 1; w <= activeCycle.weeks; w++) {
      for (const d of activeCycle.days) {
        const key = `${activeCycleId}_w${w}_d${d.id}`;
        if (sessions[key]?.completed) done++;
      }
    }
    return {
      percent: total > 0 ? Math.round((done / total) * 100) : 0,
      done,
      total,
    };
  };

  const progress = getProgress();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050505]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#22a05e] mx-auto mb-4"></div>
          <p className="text-zinc-500 text-sm font-mono">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Auth onAuthSuccess={handleAuthSuccess} />;
  }

  return (
    <>
      <Toaster position="top-center" />
      <div className="min-h-screen flex flex-col gap-4 max-w-md mx-auto bg-[#050505] pb-24 px-4 pt-3">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-[#22a05e]/10 border border-[#22a05e]/30 text-[#22a05e] rounded-lg">
              <Icons.Dumbbell />
            </span>
            <div>
              <h1 className="text-xs font-black tracking-widest text-zinc-300">FORGE SYSTEM</h1>
              <p className="text-[9px] font-mono text-zinc-500 uppercase font-bold">V3.0 PREMIUM</p>
            </div>
          </div>

          <button
            onClick={handleSignOut}
            className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-xl text-zinc-400 hover:text-red-400 transition text-xs"
          >
            <Icons.LogOut />
            <span className="font-mono text-[10px]">SAIR</span>
          </button>
        </div>

        {/* TAB: HOJE (Treino) */}
        {activeTab === 'hoje' && currentDay && (
          <div className="flex flex-col gap-4">
            <div className="bg-zinc-950 border border-zinc-900 p-4 rounded-2xl">
              <div className="flex justify-between items-center mb-3">
                <div>
                  <span className="text-[9px] font-mono text-[#22a05e] uppercase block">Ficha Ativa</span>
                  <h3 className="text-xs font-black text-white">{activeCycle?.name}</h3>
                </div>
              </div>

              <div className="bg-zinc-900/60 p-2.5 rounded-xl border border-zinc-850 mb-3">
                <div className="flex justify-between text-[10px] font-mono mb-1 text-zinc-400">
                  <span>Progresso</span>
                  <span className="text-[#22a05e] font-bold">
                    {progress.done}/{progress.total} ({progress.percent}%)
                  </span>
                </div>
                <div className="w-full bg-zinc-950 h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-[#22a05e] h-full rounded-full transition-all"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[9px] text-zinc-500 block mb-0.5">Semana</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setCurrentWeek((w) => Math.max(1, w - 1))}
                      className="p-1 bg-zinc-900 border border-zinc-850 rounded text-zinc-400"
                    >
                      ‹
                    </button>
                    <span className="flex-1 text-center font-bold text-zinc-200 font-mono py-1 bg-zinc-900 rounded">
                      S{currentWeek}
                    </span>
                    <button
                      onClick={() => setCurrentWeek((w) => Math.min(activeCycle?.weeks || 8, w + 1))}
                      className="p-1 bg-zinc-900 border border-zinc-850 rounded text-zinc-400"
                    >
                      ›
                    </button>
                  </div>
                </div>

                <div>
                  <span className="text-[9px] text-zinc-500 block mb-0.5">Treino</span>
                  <select
                    value={currentDayId}
                    onChange={(e) => setCurrentDayId(e.target.value)}
                    className="w-full bg-zinc-900 text-zinc-300 font-bold border border-zinc-850 rounded text-xs py-1.5 px-2 focus:outline-none"
                  >
                    {activeCycle?.days.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Exercícios */}
            {currentDay.exercises.map((ex, idx) => {
              const setsData = currentSession.sets_data[ex.id] || [];
              return (
                <div key={ex.id} className="bg-zinc-950 border border-zinc-900 rounded-2xl overflow-hidden">
                  <div className="p-3 bg-zinc-900/20 border-b border-zinc-900">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <span className="h-5 w-5 bg-zinc-900 text-[#22a05e] text-xs font-mono font-bold flex items-center justify-center border border-zinc-800 rounded">
                          {idx + 1}
                        </span>
                        <span className="text-xs font-extrabold text-white">{ex.name}</span>
                      </div>
                      <span className="text-[9px] font-mono text-zinc-500">
                        {ex.sets}séries • {ex.repsTarget}reps
                      </span>
                    </div>
                  </div>

                  <div className="p-3 flex flex-col gap-2">
                    {Array.from({ length: ex.sets }).map((_, setIdx) => {
                      const setVal = setsData[setIdx] || { weight: '', reps: '' };
                      const done = setVal.weight && setVal.reps;
                      return (
                        <div
                          key={setIdx}
                          className={`grid grid-cols-12 gap-2 items-center p-1 rounded-xl transition ${
                            done ? 'bg-[#22a05e]/5' : ''
                          }`}
                        >
                          <span className="col-span-2 text-[10px] font-mono font-bold text-zinc-500">
                            S{setIdx + 1}
                          </span>

                          <div className="col-span-5 flex items-center bg-zinc-900 border border-zinc-800 rounded-lg px-1">
                            <button
                              disabled={currentSession.completed}
                              onClick={() => adjustSetValue(ex.id, setIdx, 'weight', false)}
                              className="text-zinc-500 text-xs px-1 font-bold"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              placeholder="kg"
                              disabled={currentSession.completed}
                              value={setVal.weight}
                              onChange={(e) => handleSetChange(ex.id, setIdx, 'weight', e.target.value)}
                              className="w-full bg-transparent text-center font-mono font-bold text-xs text-white focus:outline-none"
                            />
                            <button
                              disabled={currentSession.completed}
                              onClick={() => adjustSetValue(ex.id, setIdx, 'weight', true)}
                              className="text-zinc-500 text-xs px-1 font-bold"
                            >
                              +
                            </button>
                          </div>

                          <div className="col-span-5 flex items-center bg-zinc-900 border border-zinc-800 rounded-lg px-1">
                            <button
                              disabled={currentSession.completed}
                              onClick={() => adjustSetValue(ex.id, setIdx, 'reps', false)}
                              className="text-zinc-500 text-xs px-1 font-bold"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              placeholder="reps"
                              disabled={currentSession.completed}
                              value={setVal.reps}
                              onChange={(e) => handleSetChange(ex.id, setIdx, 'reps', e.target.value)}
                              className="w-full bg-transparent text-center font-mono font-bold text-xs text-white focus:outline-none"
                            />
                            <button
                              disabled={currentSession.completed}
                              onClick={() => adjustSetValue(ex.id, setIdx, 'reps', true)}
                              className="text-zinc-500 text-xs px-1 font-bold"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Upload de foto */}
            {!currentSession.completed && (
              <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4">
                <label className="bg-zinc-900 border border-zinc-850 hover:border-[#22a05e] text-zinc-400 rounded-xl px-4 py-2.5 flex items-center justify-center gap-2 cursor-pointer transition text-xs font-mono">
                  <Icons.Camera />
                  <span>Adicionar Foto</span>
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>
                {workoutPhoto && (
                  <div className="mt-3 relative h-32 rounded-lg overflow-hidden">
                    <img src={workoutPhoto} className="h-full w-full object-cover" alt="Preview" />
                  </div>
                )}
              </div>
            )}

            {/* Notas */}
            <div className="bg-zinc-950 border border-zinc-900 p-4 rounded-2xl">
              <span className="text-[9px] font-mono text-zinc-500 uppercase block mb-1.5">Observações</span>
              <textarea
                rows={2}
                placeholder="Ex: Supino subiu leve, próxima semana aumentar 2kg"
                disabled={currentSession.completed}
                value={currentSession.notes || ''}
                onChange={(e) => {
                  const newSessions = { ...sessions };
                  if (!newSessions[sessionKey]) {
                    newSessions[sessionKey] = {
                      cycle_id: activeCycleId,
                      day_id: currentDay.id,
                      week: currentWeek,
                      completed: false,
                      date: '',
                      notes: '',
                      sets_data: {},
                      user_id: user.id,
                    };
                  }
                  newSessions[sessionKey].notes = e.target.value;
                  setSessions(newSessions);
                }}
                className="w-full bg-zinc-900 text-xs border border-zinc-850 rounded-xl p-2.5 focus:outline-none focus:border-[#22a05e] text-white"
              />
            </div>

            {/* Botão Finalizar */}
            <button
              onClick={completeWorkout}
              className={`w-full py-3.5 rounded-xl text-xs font-black uppercase transition ${
                currentSession.completed
                  ? 'bg-zinc-900 text-zinc-500 border border-zinc-800'
                  : 'bg-[#22a05e] text-black shadow-lg'
              }`}
            >
              {currentSession.completed ? 'Reabrir Treino' : 'Finalizar & Publicar'}
            </button>
          </div>
        )}

        {/* TAB: FEED */}
        {activeTab === 'feed' && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black text-white uppercase font-mono">Feed do Club</h2>
                <p className="text-[10px] text-zinc-500">Partilha de superação</p>
              </div>
            </div>

            {posts.length === 0 ? (
              <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-8 text-center">
                <p className="text-zinc-600 text-sm">Nenhum post ainda. Complete um treino para publicar!</p>
              </div>
            ) : (
              posts.map((post) => (
                <div key={post.id} className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-xs font-bold text-[#22a05e]">
                        {post.user_name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-white">{post.user_name}</h4>
                        <span className="text-[9px] font-mono text-zinc-500">
                          {post.user_tag} • {post.date}
                        </span>
                      </div>
                    </div>
                    <span className="text-[9px] font-mono text-[#22a05e] font-bold bg-[#22a05e]/5 border border-[#22a05e]/10 px-2 py-0.5 rounded">
                      {post.workout_name}
                    </span>
                  </div>

                  {post.photo && (
                    <div className="w-full bg-zinc-900 rounded-xl overflow-hidden border border-zinc-900 mb-3">
                      <img src={post.photo} alt="Treino" className="w-full h-auto object-cover max-h-72" />
                    </div>
                  )}

                  <p className="text-xs text-zinc-300 mb-3">{post.caption}</p>

                  <div className="flex items-center gap-4 pt-2 border-t border-zinc-900/60">
                    <div className="flex items-center gap-1.5">
                      <Icons.Heart filled={post.has_liked} />
                      <span className="font-mono text-[11px] font-bold text-zinc-400">{post.likes}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Icons.MessageCircle />
                      <span className="font-mono text-[11px] font-bold text-zinc-400">
                        {post.comments?.length || 0}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB: PERFIL */}
        {activeTab === 'perfil' && (
          <div className="flex flex-col gap-4">
            <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-6 text-center">
              <div className="h-20 w-20 rounded-full bg-zinc-900 mx-auto mb-4 flex items-center justify-center text-2xl font-black text-[#22a05e] border-2 border-[#22a05e]">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <h3 className="text-lg font-black text-white">{user.name}</h3>
              <p className="text-sm text-zinc-500 font-mono">@{user.username}</p>
              <p className="text-xs text-zinc-400 mt-2 italic">{user.bio}</p>
            </div>

            <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-4">
              <h4 className="text-xs font-bold text-white mb-3">Estatísticas</h4>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-zinc-900 p-3 rounded-xl text-center">
                  <p className="text-2xl font-black text-[#22a05e]">{progress.done}</p>
                  <p className="text-[10px] text-zinc-500 font-mono">Treinos</p>
                </div>
                <div className="bg-zinc-900 p-3 rounded-xl text-center">
                  <p className="text-2xl font-black text-[#22a05e]">{posts.length}</p>
                  <p className="text-[10px] text-zinc-500 font-mono">Posts</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Navigation */}
        <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-zinc-950/95 border-t border-zinc-900 py-3.5 px-4 flex justify-between items-center z-40 backdrop-blur-md">
          <button
            onClick={() => setActiveTab('hoje')}
            className={`flex flex-col items-center gap-1 ${
              activeTab === 'hoje' ? 'text-[#22a05e]' : 'text-zinc-500'
            }`}
          >
            <Icons.Dumbbell />
            <span className="text-[8px] font-black font-mono">TREINAR</span>
          </button>

          <button
            onClick={() => setActiveTab('feed')}
            className={`flex flex-col items-center gap-1 ${
              activeTab === 'feed' ? 'text-[#22a05e]' : 'text-zinc-500'
            }`}
          >
            <Icons.Rss />
            <span className="text-[8px] font-black font-mono">FEED</span>
          </button>

          <button
            onClick={() => setActiveTab('perfil')}
            className={`flex flex-col items-center gap-1 ${
              activeTab === 'perfil' ? 'text-[#22a05e]' : 'text-zinc-500'
            }`}
          >
            <Icons.User />
            <span className="text-[8px] font-black font-mono">PERFIL</span>
          </button>
        </nav>
      </div>
    </>
  );
}

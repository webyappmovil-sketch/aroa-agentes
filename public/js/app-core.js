(function() {
  const mainEl = document.getElementById('app-main');
  const navEl = document.getElementById('role-nav');
  const badgeEl = document.getElementById('user-badge');
  const btnLogout = document.getElementById('btn-logout');

  let currentUser = null;
  let userProfile = null;
  let activeTab = '';
  let testingAgent = null;
  let testHistory = [];
  let testSavedMsgs = [];
  let testSessionId = '';
  let testHumanMode = false;
  let histAgent = null;
  let selectedDateKey = '';

  const QR_API = atob('aHR0cHM6Ly9hcGkucXJzZXJ2ZXIuY29tL3YxL2NyZWF0ZS1xci1jb2RlLz9zaXplPTMwMHgzMDAmZGF0YT0=');

  btnLogout.onclick = async () => {
    await aroaAuth.signOut();
    location.href = './index.html';
  };

  // Modal QR Descargable PNG
  const qrModal = document.getElementById('qr-modal');
  const qrImg = document.getElementById('qr-img');
  const qrNameEl = document.getElementById('qr-agent-name');
  const qrUrlEl = document.getElementById('qr-url-preview');
  const btnDlQr = document.getElementById('btn-dl-qr');
  document.getElementById('btn-close-qr').onclick = () => qrModal.classList.add('hidden');
  qrModal.onclick = (e) => { if (e.target === qrModal) qrModal.classList.add('hidden'); };

  window.openAgentQr = function(agId, agName, bizName) {
    const base = location.origin.startsWith('http') ? location.origin : 'https://vercel.app';
    const shareUrl = `${base}/chat?id=${encodeURIComponent(agId)}&agent=${encodeURIComponent(agName)}&biz=${encodeURIComponent(bizName)}`;
    const src = QR_API + encodeURIComponent(shareUrl);
    qrNameEl.textContent = `${agName} • ${bizName}`;
    qrUrlEl.textContent = shareUrl;
    qrImg.src = src;
    qrModal.classList.remove('hidden');

    btnDlQr.onclick = async () => {
      btnDlQr.textContent = '⏳ Descargando...';
      try {
        const res = await fetch(src);
        const blob = await res.blob();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `QR_${agName.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        btnDlQr.textContent = '✅ Descargado';
      } catch (e) {
        window.open(src, '_blank');
      }
      setTimeout(() => { btnDlQr.textContent = '⬇️ Descargar QR (PNG)'; }, 2000);
    };
  };

  window.copyAgentLink = function(btn, agId, agName, bizName) {
    const base = location.origin.startsWith('http') ? location.origin : 'https://vercel.app';
    const url = `${base}/chat?id=${encodeURIComponent(agId)}&agent=${encodeURIComponent(agName)}&biz=${encodeURIComponent(bizName)}`;
    if (navigator.clipboard) navigator.clipboard.writeText(url);
    const prev = btn.textContent;
    btn.textContent = '✅ Copiado';
    setTimeout(() => { btn.textContent = prev; }, 1800);
  };

  window.copyInviteLink = function(btn, role, docId, franchiseId) {
    const base = location.origin.startsWith('http') ? location.origin : 'https://vercel.app';
    let url = `${base}/?invite=${role}&id=${encodeURIComponent(docId)}`;
    if (franchiseId) url += `&fid=${encodeURIComponent(franchiseId)}`;
    if (navigator.clipboard) navigator.clipboard.writeText(url);
    const prev = btn.textContent;
    btn.textContent = '✅ Link Copiado';
    setTimeout(() => { btn.textContent = prev; }, 1800);
  };

    function getMenuForRole(role) {
    if (role === 'super_admin') {
      return [
        { id: 'agents', label: '🤖 Mis Agentes 24/7' },
        { id: 'franchises', label: '🏢 Franquicias' },
        { id: 'sellers', label: '🤝 Vendedores' },
        { id: 'businesses', label: '🏪 Negocios' },
        { id: 'payments', label: '💳 Pagos' }
      ];
    }
    if (role === 'franchise') {
      return [
        { id: 'agents', label: '🤖 Mis Agentes Propios' },
        { id: 'sellers', label: '🤝 Crear Vendedores' },
        { id: 'businesses', label: '🏪 Negocios' },
        { id: 'payments', label: '💳 Pagos' }
      ];
    }
    return [
      { id: 'businesses', label: '🏪 Mis Negocios' },
      { id: 'agents', label: '🤖 Mis Agentes' }
    ];
  }
  function renderNav() {
    const items = getMenuForRole(userProfile.role);
    if (!activeTab || !items.some(i => i.id === activeTab)) activeTab = items[0].id;
    navEl.innerHTML = items.map(item => {
      const active = item.id === activeTab;
      return `${'<' + 'button'} type="button" onclick="window.switchTab('${item.id}')" class="px-3.5 py-2.5 rounded-xl text-left text-xs sm:text-sm font-extrabold whitespace-nowrap transition ${active ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20' : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'}">${item.label}</button>`;
    }).join('');
  }
  window.switchTab = function(tabId) {
    activeTab = tabId;
    testingAgent = null;
    histAgent = null;
    renderNav();
    renderCurrentTab();
  };
  async function renderCurrentTab() {
    try {
      if (activeTab === 'agents') return await renderAgentsTab();
      if (activeTab === 'franchises') return await renderFranchisesTab();
      if (activeTab === 'sellers') return await renderSellersTab();
      if (activeTab === 'businesses') return await renderBusinessesTab();
      if (activeTab === 'payments') return await renderPaymentsTab();
    } catch (err) {
      mainEl.innerHTML = `<div class="p-5 rounded-2xl bg-red-500/15 border border-red-500/40 text-xs text-red-200">⚠️ Error cargando sección: ${err.message || err}</div>`;
    }
  }
  async function renderAgentsTab() {
    const isSeller = userProfile.role === 'seller';
    let snap;
    if (userProfile.role === 'super_admin') {
      snap = await aroaDb.collection('agents').get();
    } else {
      snap = await aroaDb.collection('agents').where('ownerUid', '==', currentUser.uid).get();
    }
    const agents = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    let approvedBiz = new Array();
    if (isSeller) {
      const bSnap = await aroaDb.collection('businesses').where('sellerUid', '==', currentUser.uid).get();
      approvedBiz = bSnap.docs.map(d => ({ id: d.id, ...d.data() })).filter(b => b.status === 'activo');
      if (agents.length === 0) {
        const demoRef = aroaDb.collection('agents').doc();
        const demoData = {
          name: `Asistente Demo • ${userProfile.name}`,
          bizName: 'Demostración Comercial 24/7',
          goal: 'Agendar Citas (Setter)',
          isDemo: true,
          knowledge: 'Empresa: AROA IA\nServicios: Asistentes Virtuales IA 24/7 para Web, QR y Telegram.',
          systemPrompt: 'Eres un asistente virtual comercial 24/7. Demuestra al dueño del negocio cómo atiendes clientes, respondes preguntas y recoges su WhatsApp para cerrar ventas.',
          welcome: `¡Hola! 👋 Soy el Asistente IA de demostración de ${userProfile.name}. Pregúntame lo que quieras para ver cómo atiendo a tus clientes 24/7.`,
          tgToken: '',
          tgChatId: '',
          ownerUid: currentUser.uid,
          ownerRole: 'seller',
          createdAt: new Date().toISOString(),
          dateKey: aroaFormatDateKey()
        };
        await demoRef.set(demoData);
        agents.push({ id: demoRef.id, ...demoData });
      }
    }
    const canCreate = !isSeller || approvedBiz.length > 0;
    const visibleAgents = testingAgent ? agents.filter(a => a.id === testingAgent.id) : agents;
    mainEl.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-4 rounded-2xl">
        <div>
          <h1 class="text-base sm:text-lg font-black text-white">${isSeller ? '🤖 Mis Agentes (Demo + Negocios Activos)' : '🤖 Estudio de Agentes IA 24/7'}</h1>
          <p class="text-xs text-slate-400">${isSeller ? (approvedBiz.length > 0 ? `Tienes ${approvedBiz.length} negocio(s) aprobados para crear su agente definitivo.` : 'Usa tu Agente Demo para vender. Para crear agentes reales, solicita activación en Mis Negocios.') : 'Extrae info de cualquier web, suma tu experiencia, genera el prompt experto y despliega con QR y Telegram.'}</p>
        </div>
        ${(canCreate && !testingAgent) ? `${'<' + 'button'} type="button" id="btn-toggle-new-agent" class="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs">+ ${isSeller ? 'Crear Agente de Negocio Aprobado' : 'Nuevo Agente IA'}</button>` : ''}
      </div>
      <form id="form-agent" class="hidden bg-slate-900 border border-cyan-500/40 p-5 rounded-2xl space-y-4 shadow-2xl">
        <div class="flex justify-between items-center border-b border-slate-800 pb-3">
          <h2 id="form-agent-title" class="text-sm sm:text-base font-extrabold text-amber-300">✨ Configurar Agente IA 24/7</h2>
          ${'<' + 'button'} type="button" id="btn-cancel-agent" class="text-xs text-slate-400 hover:text-white font-bold">✕ Cerrar</button>
        </div>
        <input type="hidden" id="ag-id" />
        <div class="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2">
          <label class="block text-xs font-extrabold text-cyan-400">🌐 1. Extraer Información desde URL de la Web (se suma a tu información manual)</label>
          <div class="flex flex-wrap gap-2">
            <input id="ag-url" type="text" placeholder="https://webdelcliente.com" class="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white outline-none focus:border-cyan-400" />
            ${'<' + 'button'} type="button" id="btn-extract-web" class="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs transition">🌐 Extraer Web + Crear Prompt</button>
          </div>
        </div>
        <div class="grid sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-300 mb-1">Nombre del Agente</label>
            <input id="ag-name" required placeholder="Ej. Aroa • Asistente Ventas" class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-300 mb-1">Nombre del Negocio</label>
            ${isSeller ? `${'<' + 'select'} id="ag-biz" required class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white">${approvedBiz.map(b => `<option value="${b.bizName}">${b.bizName}</option>`).join('')}</select>` : `<input id="ag-biz" required placeholder="Ej. Ecuaweb y App Móvil" class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />`}
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-300 mb-1">Objetivo Principal</label>
            ${'<' + 'select'} id="ag-goal" class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white">
              <option value="Agendar Citas (Setter)">📅 Agendar Citas (Setter)</option>
              <option value="Soporte 24/7">🛠️ Soporte 24/7</option>
              <option value="Cualificar Leads y Ventas">💰 Cualificar Leads y Ventas</option>
              <option value="Atención al Cliente y Pedidos">🛍️ Atención al Cliente y Pedidos</option>
            </select>
          </div>
        </div>
        <div>
          <label class="block text-xs font-extrabold text-sky-300 mb-1">📘 2. Base de Conocimiento (Info extraída de la Web + Experiencia y datos manuales)</label>
          <textarea id="ag-knowledge" rows="4" placeholder="Servicios, precios, horarios y experiencia del negocio..." class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white leading-relaxed"></textarea>
        </div>
        <div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="text-xs font-extrabold text-pink-400">🎯 3. Prompt Principal del Sistema (Cerebro del Agente)</label>
            <div class="flex gap-2">
              ${'<' + 'button'} type="button" id="btn-copy-prompt" class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-[11px]">📋 Copiar Prompt</button>
              ${'<' + 'button'} type="button" id="btn-gen-expert" class="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-[11px]">👑 Generar Prompt Experto</button>
            </div>
          </div>
          <textarea id="ag-prompt" rows="4" required placeholder="Pulsa 'Generar Prompt Experto' o 'Extraer Web + Crear Prompt'..." class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white leading-relaxed"></textarea>
        </div>
        <div class="grid sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800">
          <div>
            <label class="block text-xs font-bold text-slate-300 mb-1">Saludo inicial al abrir QR/Link</label>
            <input id="ag-welcome" placeholder="¡Hola! 👋 Soy Aroa, ¿en qué puedo ayudarte?" class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
          </div>
          <div>
            <label class="block text-xs font-bold text-cyan-300 mb-1">Telegram Bot Token (Cliente)</label>
            <input id="ag-tg-token" placeholder="9252752373:AAH..." class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
          </div>
          <div>
            ${'<' + 'label'} class="block text-xs font-bold text-cyan-300 mb-1">Telegram Chat ID (Cliente)</label>
            <input id="ag-tg-chat" placeholder="9165407568" class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
          ${'<' + 'button'} type="button" id="btn-copy-all" class="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs">📋 Copiar Todo (Prompt + Conocimiento)</button>
          ${'<' + 'button'} type="submit" class="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs">💾 Guardar Agente IA</button>
        </div>
      </form>
      <div id="live-test-zone"></div>
      <div id="history-zone"></div>
      <div class="grid md:grid-cols-2 gap-4">
        ${visibleAgents.length === 0 ? '<div class="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-400">Aún no has creado ningún agente.</div>' : ''}
        ${visibleAgents.map(ag => `
          <div class="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between space-y-3">
            <div>
              <div class="flex items-start justify-between gap-2">
                <div>
                  <span class="text-[11px] font-bold text-emerald-400">● ${ag.isDemo ? 'Agente Demo' : 'Activo 24/7'} • ${ag.bizName}</span>
                  <h3 class="text-base font-black text-white mt-0.5">🤖 ${ag.name}</h3>
                  <div class="text-[11px] font-bold text-cyan-300">Objetivo: ${ag.goal || 'Soporte 24/7'}</div>
                </div>
                <div class="flex gap-1.5 shrink-0">
                  ${'<' + 'button'} type="button" onclick="window.startTestAgent('${ag.id}')" class="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-extrabold text-xs">▶ Probar</button>
                  ${(!isSeller || !ag.isDemo) ? `${'<' + 'button'} type="button" onclick="window.editAgent('${ag.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-bold text-xs">Editar</button>` : ''}
                </div>
              </div>
              <p class="text-xs text-slate-400 mt-2 line-clamp-2">${ag.systemPrompt || ''}</p>
            </div>
            <div class="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800">
              ${'<' + 'button'} type="button" onclick="window.openHistoryModal('${ag.id}', '${ag.name.replace(/'/g, '')}')" class="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-bold text-[11px]">📜 Histórico</button>
              ${'<' + 'button'} type="button" onclick="window.copyAgentLink(this, '${ag.id}', '${ag.name.replace(/'/g, '')}', '${ag.bizName.replace(/'/g, '')}')" class="px-2.5 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/40 text-sky-300 font-bold text-[11px]">🔗 Link</button>
              ${'<' + 'button'} type="button" onclick="window.openAgentQr('${ag.id}', '${ag.name.replace(/'/g, '')}', '${ag.bizName.replace(/'/g, '')}')" class="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold text-[11px]">📱 QR</button>
              ${(!isSeller || !ag.isDemo) ? `${'<' + 'button'} type="button" onclick="window.deleteAgent('${ag.id}', '${ag.name.replace(/'/g, '')}')" class="ml-auto px-2.5 py-1.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 font-bold text-[11px]">🗑️</button>` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    `;
    const btnNew = document.getElementById('btn-toggle-new-agent');
    const formAg = document.getElementById('form-agent');
    if (btnNew) {
      btnNew.onclick = () => {
        formAg.reset();
        document.getElementById('ag-id').value = '';
        formAg.classList.remove('hidden');
      };
    }
    document.getElementById('btn-cancel-agent').onclick = () => formAg.classList.add('hidden');
    async function runPromptBuilder(mode) {
      const btn = mode === 'extract' ? document.getElementById('btn-extract-web') : document.getElementById('btn-gen-expert');
      const prevTxt = btn.textContent;
      btn.disabled = true;
      btn.textContent = '⏳ Generando con IA...';
      try {
        const res = await fetch('/api/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode,
            url: document.getElementById('ag-url').value.trim(),
            agentName: document.getElementById('ag-name').value.trim(),
            goal: document.getElementById('ag-goal').value,
            manualKnowledge: document.getElementById('ag-knowledge').value.trim()
          })
        });
        const data = await res.json();
        if (data.knowledge) document.getElementById('ag-knowledge').value = data.knowledge;
        if (data.prompt) document.getElementById('ag-prompt').value = data.prompt;
      } catch (e) {}
      btn.disabled = false;
      btn.textContent = prevTxt;
    }
    document.getElementById('btn-extract-web').onclick = () => runPromptBuilder('extract');
    document.getElementById('btn-gen-expert').onclick = () => runPromptBuilder('expert');
    document.getElementById('btn-copy-prompt').onclick = function() {
      const txt = document.getElementById('ag-prompt').value;
      if (navigator.clipboard && txt) navigator.clipboard.writeText(txt);
      this.textContent = '✅ Copiado';
      setTimeout(() => { this.textContent = '📋 Copiar Prompt'; }, 1600);
    };
    document.getElementById('btn-copy-all').onclick = function() {
      const all = `PROMPT:\n${document.getElementById('ag-prompt').value}\n\nBASE DE CONOCIMIENTO:\n${document.getElementById('ag-knowledge').value}`;
      if (navigator.clipboard) navigator.clipboard.writeText(all);
      this.textContent = '✅ Todo Copiado';
      setTimeout(() => { this.textContent = '📋 Copiar Todo (Prompt + Conocimiento)'; }, 1600);
    };
    formAg.onsubmit = async (e) => {
      e.preventDefault();
      const id = document.getElementById('ag-id').value;
      const knowledge = document.getElementById('ag-knowledge').value.trim();
      const rawPrompt = document.getElementById('ag-prompt').value.trim();
      const payload = {
        url: document.getElementById('ag-url').value.trim(),
        name: document.getElementById('ag-name').value.trim(),
        bizName: document.getElementById('ag-biz').value.trim(),
        goal: document.getElementById('ag-goal').value,
        knowledge,
        systemPrompt: knowledge ? `${rawPrompt}\n\nBASE DE CONOCIMIENTO:\n${knowledge}` : rawPrompt,
        rawPrompt,
        welcome: document.getElementById('ag-welcome').value.trim(),
        tgToken: document.getElementById('ag-tg-token').value.trim(),
        tgChatId: document.getElementById('ag-tg-chat').value.trim(),
        ownerUid: currentUser.uid,
        ownerRole: userProfile.role,
        updatedAt: new Date().toISOString()
      };
      if (id) {
        await aroaDb.collection('agents').doc(id).set(payload, { merge: true });
      } else {
        payload.createdAt = new Date().toISOString();
        payload.dateKey = aroaFormatDateKey();
        await aroaDb.collection('agents').add(payload);
      }
      renderAgentsTab();
    };
    window.editAgent = (id) => {
      const ag = agents.find(x => x.id === id);
      if (!ag) return;
      document.getElementById('ag-id').value = ag.id;
      document.getElementById('ag-url').value = ag.url || '';
      document.getElementById('ag-name').value = ag.name || '';
      document.getElementById('ag-biz').value = ag.bizName || '';
      document.getElementById('ag-goal').value = ag.goal || 'Agendar Citas (Setter)';
      document.getElementById('ag-knowledge').value = ag.knowledge || '';
      document.getElementById('ag-prompt').value = ag.rawPrompt || ag.systemPrompt || '';
      document.getElementById('ag-welcome').value = ag.welcome || '';
      document.getElementById('ag-tg-token').value = ag.tgToken || '';
      document.getElementById('ag-tg-chat').value = ag.tgChatId || '';
      formAg.classList.remove('hidden');
      formAg.scrollIntoView({ behavior: 'smooth' });
    };
    window.deleteAgent = async (id, name) => {
      if (!confirm(`¿Eliminar definitivamente el agente "${name}"?`)) return;
      await aroaDb.collection('agents').doc(id).delete();
      renderAgentsTab();
    };
    window.startTestAgent = (id) => {
      testingAgent = agents.find(x => x.id === id) || null;
      histAgent = null;
      testHistory = new Array();
      testSavedMsgs = new Array();
      testSessionId = 'test_' + Date.now();
      testHumanMode = false;
      renderAgentsTab();
    };
    if (testingAgent) renderLiveTestBox();
    if (histAgent) renderHistoryBox();
  }
  function renderLiveTestBox() {
    const zone = document.getElementById('live-test-zone');
    if (!zone || !testingAgent) return;
    const welcome = testingAgent.welcome || `¡Hola! 👋 Soy ${testingAgent.name} de ${testingAgent.bizName}. ¿En qué puedo ayudarte hoy?`;
    if (testSavedMsgs.length === 0) {
      testSavedMsgs.push({ who: 'Agente IA', text: welcome, time: aroaFormatTime() });
    }
    zone.innerHTML = `
      <div class="bg-[#0b141a] border border-emerald-500/60 rounded-2xl overflow-hidden shadow-xl">
        <div class="bg-[#008069] px-4 py-3 flex items-center justify-between">
          <div>
            <div class="font-extrabold text-sm text-white">💬 Prueba en Vivo: ${testingAgent.name}</div>
            <div id="test-status" class="text-[11px] text-emerald-100">• en línea • Respuesta IA 24/7</div>
          </div>
          ${'<' + 'button'} type="button" id="btn-close-test" class="px-3 py-1 rounded-lg bg-black/25 text-xs font-bold text-white">✕ Cerrar prueba</button>
        </div>
        <div class="p-3 bg-slate-900 border-b border-slate-800 flex flex-wrap gap-2">
          ${'<' + 'form'} id="human-form" class="flex-1 flex gap-2 min-w-[220px]">
            ${'<' + 'input'} id="human-input" placeholder="Intervenir como persona (pausa al bot)..." class="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-amber-400/60 text-xs text-white outline-none" />
            ${'<' + 'button'} type="submit" class="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-xs">👤 Responder como Persona</button>
          </form>
          ${'<' + 'button'} type="button" id="btn-resume-bot" class="hidden px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400 text-emerald-300 font-bold text-xs">🤖 Reactivar IA</button>
        </div>
        <div id="test-msgs" class="p-4 h-64 overflow-y-auto flex flex-col gap-2"></div>
        ${'<' + 'form'} id="test-form" class="p-2.5 bg-[#1f2c34] flex gap-2">
          ${'<' + 'input'} id="test-input" placeholder="Simula un mensaje de cliente aquí..." class="flex-1 px-4 py-2 rounded-full bg-[#2a3942] text-sm text-white outline-none" />
          ${'<' + 'button'} type="submit" class="w-10 h-10 rounded-full bg-[#00a884] text-white font-extrabold">➤</button>
        </form>
      </div>
    `;
    const msgsBox = document.getElementById('test-msgs');
    const statusEl = document.getElementById('test-status');
    const btnResume = document.getElementById('btn-resume-bot');
    function paintMsgs() {
      msgsBox.innerHTML = '';
      testSavedMsgs.forEach(m => {
        const d = document.createElement('div');
        if (m.who === 'Cliente') {
          d.className = 'self-end max-w-[82%] bg-[#005c4b] text-white px-3.5 py-2 rounded-2xl text-xs sm:text-sm';
          d.textContent = m.text;
        } else if (m.who === 'Asesor Humano') {
          d.className = 'self-start max-w-[85%] bg-slate-800 border border-amber-400 text-white px-3.5 py-2 rounded-2xl text-xs sm:text-sm';
          d.innerHTML = `<div class="text-[10px] font-extrabold text-amber-300">👤 ${userProfile.name} • En vivo</div><div></div>`;
          d.lastElementChild.textContent = m.text;
        } else {
          d.className = 'self-start max-w-[85%] bg-[#1f2c34] text-slate-100 px-3.5 py-2 rounded-2xl text-xs sm:text-sm';
          d.textContent = m.text;
        }
        msgsBox.appendChild(d);
      });
      msgsBox.scrollTop = msgsBox.scrollHeight;
    }
    async function saveTestConv() {
      await aroaDb.collection('conversations').doc(testSessionId).set({
        sessionId: testSessionId,
        agentId: testingAgent.id,
        agentName: testingAgent.name,
        bizName: testingAgent.bizName,
        ownerUid: currentUser.uid,
        dateKey: aroaFormatDateKey(),
        timeStr: aroaFormatTime(),
        updatedAt: new Date().toISOString(),
        messages: testSavedMsgs
      }, { merge: true }).catch(() => {});
    }
    paintMsgs();
    document.getElementById('btn-close-test').onclick = () => { testingAgent = null; renderAgentsTab(); };
    btnResume.onclick = () => {
      testHumanMode = false;
      btnResume.classList.add('hidden');
      statusEl.textContent = '• en línea • Respuesta IA 24/7';
      statusEl.className = 'text-[11px] text-emerald-100';
    };
    document.getElementById('human-form').onsubmit = async (e) => {
      e.preventDefault();
      const inp = document.getElementById('human-input');
      const val = inp.value.trim();
      if (!val) return;
      inp.value = '';
      testHumanMode = true;
      btnResume.classList.remove('hidden');
      statusEl.textContent = '• en línea • 👤 Asesor Humano en Vivo';
      statusEl.className = 'text-[11px] text-amber-300 font-bold';
      testSavedMsgs.push({ who: 'Asesor Humano', text: val, time: aroaFormatTime() });
      paintMsgs();
      await saveTestConv();
    };
    document.getElementById('test-form').onsubmit = async (e) => {
      e.preventDefault();
      const inp = document.getElementById('test-input');
      const val = inp.value.trim();
      if (!val) return;
      inp.value = '';
      testSavedMsgs.push({ who: 'Cliente', text: val, time: aroaFormatTime() });
      testHistory.push({ role: 'user', text: val });
      paintMsgs();
      await saveTestConv();
      if (testHumanMode) return;
      statusEl.textContent = '✍️ escribiendo...';
      const typ = document.createElement('div');
      typ.className = 'self-start bg-[#1f2c34] text-slate-400 px-3.5 py-2 rounded-2xl text-xs inline-flex items-center gap-1';
      typ.textContent = 'escribiendo...';
      msgsBox.appendChild(typ);
      msgsBox.scrollTop = msgsBox.scrollHeight;
      const t0 = Date.now();
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agentName: testingAgent.name,
            bizName: testingAgent.bizName,
            systemPrompt: testingAgent.systemPrompt,
            messages: testHistory,
            tgToken: testingAgent.tgToken,
            tgChatId: testingAgent.tgChatId
          })
        });
        const data = await res.json();
        const wait = Math.max(0, 1200 - (Date.now() - t0));
        setTimeout(async () => {
          typ.remove();
          if (testHumanMode) return;
          statusEl.textContent = '• en línea • Respuesta IA 24/7';
          const reply = data.reply || '¡Gracias por escribirnos! ¿Nos dejas tu WhatsApp?';
          testHistory.push({ role: 'model', text: reply });
          testSavedMsgs.push({ who: 'Agente IA', text: reply, time: aroaFormatTime() });
          paintMsgs();
          await saveTestConv();
        }, wait);
      } catch (err) {
        typ.remove();
        statusEl.textContent = '• en línea • Respuesta IA 24/7';
      }
    };
  }
  window.openHistoryModal = function(agId, agName) {
    testingAgent = null;
    histAgent = { id: agId, name: agName };
    selectedDateKey = '';
    renderAgentsTab();
  };
  async function renderHistoryBox() {
    const zone = document.getElementById('history-zone');
    if (!zone || !histAgent) return;
    zone.innerHTML = `<div class="p-4 rounded-2xl bg-slate-900 border border-cyan-500/40 text-xs text-slate-400">Cargando histórico por fecha de ${histAgent.name}...</div>`;
    const snap = await aroaDb.collection('conversations').where('agentId', '==', histAgent.id).get();
    const convs = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    const byDate = {};
    convs.forEach(c => {
      const dk = c.dateKey || 'Sin fecha';
      if (!byDate[dk]) byDate[dk] = new Array();
      byDate[dk].push(c);
    });
    const dates = Object.keys(byDate);
    if (!selectedDateKey && dates.length > 0) selectedDateKey = dates.at(0);
    const dayConvs = selectedDateKey ? (byDate[selectedDateKey] || new Array()) : new Array();
    zone.innerHTML = `
      <div class="bg-slate-900 border border-cyan-500/50 rounded-2xl p-4 space-y-3">
        <div class="flex items-center justify-between border-b border-slate-800 pb-2.5">
          <div>
            <h3 class="text-sm font-extrabold text-cyan-300">📜 Histórico por Fecha: ${histAgent.name}</h3>
            <p class="text-[11px] text-slate-400">Selecciona un día para abrir las conversaciones guardadas.</p>
          </div>
          ${'<' + 'button'} type="button" id="btn-close-hist" class="px-3 py-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-300">✕ Cerrar</button>
        </div>
        ${dates.length === 0 ? '<div class="text-xs text-slate-400">Aún no hay conversaciones registradas para este agente.</div>' : `
          <div class="flex flex-wrap gap-2">
            ${dates.map(dk => `${'<' + 'button'} type="button" onclick="window.selectHistDate('${dk}')" class="px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${dk === selectedDateKey ? 'bg-cyan-500 text-slate-950' : 'bg-slate-950 border border-slate-800 text-slate-300'}">📅 ${dk} (${byDate[dk].length})</button>`).join('')}
          </div>
          <div class="space-y-3 pt-2">
            ${dayConvs.map(c => `
              <div class="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                <div class="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800/80 pb-1.5">
                  <span>🕒 Hora: <strong class="text-white">${c.timeStr || ''}</strong> • ${(c.messages || new Array()).length} mensajes</span>
                  ${'<' + 'button'} type="button" onclick="window.deleteConvDoc('${c.id}')" class="text-red-400 hover:text-red-300 font-bold">🗑️ Eliminar</button>
                </div>
                <div class="space-y-1.5 max-h-48 overflow-y-auto">
                  ${(c.messages || new Array()).map(m => `<div class="text-xs px-2.5 py-1.5 rounded-lg ${m.who === 'Cliente' ? 'bg-emerald-500/15 text-emerald-200' : (m.who === 'Asesor Humano' ? 'bg-amber-500/15 text-amber-200' : 'bg-slate-900 text-slate-300')}"><strong>${m.who}:</strong> ${m.text}</div>`).join('')}
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
    document.getElementById('btn-close-hist').onclick = () => { histAgent = null; renderAgentsTab(); };
    window.selectHistDate = (dk) => { selectedDateKey = dk; renderHistoryBox(); };
    window.deleteConvDoc = async (docId) => {
      if (!confirm('¿Eliminar esta conversación definitivamente?')) return;
      await aroaDb.collection('conversations').doc(docId).delete();
      renderHistoryBox();
    };
  }
  async function renderFranchisesTab() {
    const snap = await aroaDb.collection('franchises').get();
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    mainEl.innerHTML = `
      <div class="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
        <h1 class="text-base sm:text-lg font-black text-white">🏢 Gestión de Franquiciados</h1>
        <p class="text-xs text-slate-400">Crea franquiciados y envíales su enlace único para activar su panel comercial.</p>
      </div>
      \x3cform id="form-franchise" class="bg-slate-900 border border-slate-800 p-4 rounded-2xl grid sm:grid-cols-5 gap-2.5">
        \x3cinput id="fr-name" required placeholder="Nombre franquiciado" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        \x3cinput id="fr-phone" required placeholder="Teléfono / WhatsApp" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        \x3cinput id="fr-email" type="email" required placeholder="Correo electrónico" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        \x3cinput id="fr-date" type="date" required class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        \x3cbutton type="submit" class="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs">+ Crear Franquicia\x3c/button>
      \x3c/form>
      <div class="space-y-2">
        ${list.length === 0 ? '<div class="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-500">No hay franquiciados registrados aún.</div>' : list.map(f => `
          <div class="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="space-y-0.5">
              <div class="font-extrabold text-white text-sm">🏢 ${f.name} <span class="ml-2 px-2 py-0.5 rounded-full text-[10px] ${f.status === 'activo' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}">${f.status || 'pendiente'}</span></div>
              <div class="text-slate-400">📞 ${f.phone} • ✉️ ${f.email} • 📅 ${f.date || ''}</div>
            </div>
            <div class="flex gap-2">
              \x3cbutton type="button" onclick="window.copyInviteLink(this, 'franchise', '${f.id}', '')" class="px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-bold">🔗 Copiar Link\x3c/button>
              \x3cbutton type="button" onclick="window.delDoc('franchises', '${f.id}')" class="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 font-bold">🗑️\x3c/button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('form-franchise').onsubmit = async (e) => {
      e.preventDefault();
      await aroaDb.collection('franchises').add({
        name: document.getElementById('fr-name').value.trim(),
        phone: document.getElementById('fr-phone').value.trim(),
        email: document.getElementById('fr-email').value.trim(),
        date: document.getElementById('fr-date').value,
        status: 'pendiente',
        createdAt: new Date().toISOString()
      });
      renderFranchisesTab();
    };
  }
  async function renderSellersTab() {
    let snap;
    if (userProfile.role === 'super_admin') {
      snap = await aroaDb.collection('sellers').get();
    } else {
      snap = await aroaDb.collection('sellers').where('franchiseId', '==', userProfile.franchiseId || currentUser.uid).get();
    }
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const myFid = userProfile.franchiseId || currentUser.uid;
    mainEl.innerHTML = `
      <div class="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
        <h1 class="text-base sm:text-lg font-black text-white">🤝 Equipo de Vendedores</h1>
        <p class="text-xs text-slate-400">Crea vendedores y comparte su enlace único para que entren con su agente de prueba y registro de negocios.</p>
      </div>
      \x3cform id="form-seller" class="bg-slate-900 border border-slate-800 p-4 rounded-2xl grid sm:grid-cols-5 gap-2.5">
        \x3cinput id="sl-name" required placeholder="Nombre vendedor" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        \x3cinput id="sl-phone" required placeholder="Teléfono / WhatsApp" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        \x3cinput id="sl-email" type="email" required placeholder="Correo electrónico" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        \x3cinput id="sl-date" type="date" required class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        \x3cbutton type="submit" class="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs">+ Crear Vendedor\x3c/button>
      \x3c/form>
      <div class="space-y-2">
        ${list.length === 0 ? '<div class="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-500">No hay vendedores registrados aún.</div>' : list.map(s => `
          <div class="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="space-y-0.5">
              <div class="font-extrabold text-white text-sm">🤝 ${s.name} <span class="ml-2 px-2 py-0.5 rounded-full text-[10px] ${s.status === 'activo' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}">${s.status || 'pendiente'}</span></div>
              <div class="text-slate-400">📞 ${s.phone} • ✉️ ${s.email} • 📅 ${s.date || ''}</div>
            </div>
            <div class="flex gap-2">
              \x3cbutton type="button" onclick="window.copyInviteLink(this, 'seller', '${s.id}', '${s.franchiseId || myFid}')" class="px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-bold">🔗 Copiar Link\x3c/button>
              \x3cbutton type="button" onclick="window.delDoc('sellers', '${s.id}')" class="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 font-bold">🗑️\x3c/button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('form-seller').onsubmit = async (e) => {
      e.preventDefault();
      await aroaDb.collection('sellers').add({
        name: document.getElementById('sl-name').value.trim(),
        phone: document.getElementById('sl-phone').value.trim(),
        email: document.getElementById('sl-email').value.trim(),
        date: document.getElementById('sl-date').value,
        franchiseId: myFid,
        status: 'pendiente',
        createdAt: new Date().toISOString()
      });
      renderSellersTab();
    };
  }
  async function renderBusinessesTab() {
    const isSeller = userProfile.role === 'seller';
    let snap;
    if (userProfile.role === 'super_admin') {
      snap = await aroaDb.collection('businesses').get();
    } else if (userProfile.role === 'franchise') {
      snap = await aroaDb.collection('businesses').where('franchiseId', '==', userProfile.franchiseId || currentUser.uid).get();
    } else {
      snap = await aroaDb.collection('businesses').where('sellerUid', '==', currentUser.uid).get();
    }
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    mainEl.innerHTML = `
      <div class="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
        <h1 class="text-base sm:text-lg font-black text-white">🏪 Negocios Captados y Activaciones</h1>
        <p class="text-xs text-slate-400">${isSeller ? 'Registra tus negocios y solicita la activación de su agente IA una vez acordado el plan.' : 'Revisa los negocios captados y confirma el pago para habilitar el agente IA al vendedor.'}</p>
      </div>
      \x3cform id="form-biz" class="bg-slate-900 border border-slate-800 p-4 rounded-2xl grid sm:grid-cols-6 gap-2.5">
        \x3cinput id="bz-name" required placeholder="Nombre del negocio" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        \x3cinput id="bz-contact" required placeholder="Persona de contacto" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        \x3cinput id="bz-phone" required placeholder="Teléfono / WhatsApp" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        \x3cselect id="bz-plan" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white">
          <option value="49">Plan Negocio (49 €)</option>
          <option value="99">Plan Pro (99 €)</option>
        \x3c/select>
        \x3cinput id="bz-date" type="date" required value="${new Date().toISOString().slice(0,10)}" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        \x3cbutton type="submit" class="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs">+ Registrar Negocio\x3c/button>
      \x3c/form>
      <div class="space-y-2.5">
        ${list.length === 0 ? '<div class="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-500">No hay negocios registrados todavía.</div>' : list.map(b => {
          const st = b.status || 'sin_solicitar';
          const badge = st === 'activo'
            ? '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/20 text-emerald-300">✅ Pago Confirmado • Agente Habilitado</span>'
            : (st === 'pendiente_pago'
              ? '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500/20 text-amber-300">⏳ Pendiente de Confirmación de Pago</span>'
              : '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300">📋 Prospecto Registrado</span>');
          return `
            \x3cdiv class="p-4 rounded-2xl bg-slate-900 border ${st === 'pendiente_pago' ? 'border-amber-400/50' : 'border-slate-800'} flex flex-wrap items-center justify-between gap-3 text-xs">
              \x3cdiv class="space-y-1">
                \x3cdiv class="font-extrabold text-white text-sm flex flex-wrap items-center gap-2">🏪 ${b.bizName} ${badge}\x3c/div>
                \x3cdiv class="text-slate-400">👤 ${b.contact} • 📞 ${b.phone} • 💳 Plan ${b.planAmount || '49'} €/mes • 📅 ${b.date || ''} • Vendedor: \x3cstrong class="text-cyan-300">${b.sellerName || ''}\x3c/strong>\x3c/div>
              \x3c/div>
              \x3cdiv class="flex flex-wrap items-center gap-2">
                ${(isSeller && st === 'sin_solicitar') ? `\x3cbutton type="button" onclick="window.requestBizActivation('${b.id}')" class="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold">📩 Solicitar Activación de Agente\x3c/button>` : ''}
                ${(!isSeller && st !== 'activo') ? `\x3cbutton type="button" onclick="window.approveBizPayment('${b.id}', '${b.bizName.replace(/'/g, '')}', '${b.planAmount || '49'}')" class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold">✅ Confirmar Pago y Activar\x3c/button>` : ''}
                \x3cbutton type="button" onclick="window.delDoc('businesses', '${b.id}')" class="px-2.5 py-1.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 font-bold">🗑️\x3c/button>
              \x3c/div>
            \x3c/div>
          `;
        }).join('')}
      \x3c/div>
    `;
    document.getElementById('form-biz').onsubmit = async (e) => {
      e.preventDefault();
      await aroaDb.collection('businesses').add({
        bizName: document.getElementById('bz-name').value.trim(),
        contact: document.getElementById('bz-contact').value.trim(),
        phone: document.getElementById('bz-phone').value.trim(),
        planAmount: document.getElementById('bz-plan').value,
        date: document.getElementById('bz-date').value,
        status: isSeller ? 'sin_solicitar' : 'activo',
        sellerUid: currentUser.uid,
        sellerName: userProfile.name,
        franchiseId: userProfile.franchiseId || currentUser.uid,
        createdAt: new Date().toISOString()
      });
      renderBusinessesTab();
    };
    window.requestBizActivation = async (bizId) => {
      await aroaDb.collection('businesses').doc(bizId).set({
        status: 'pendiente_pago',
        requestedAt: new Date().toISOString()
      }, { merge: true });
      alert('✅ Solicitud enviada. En cuanto tu Franquiciado o Administrador confirme el pago, podrás crear el agente.');
      renderBusinessesTab();
    };
    window.approveBizPayment = async (bizId, bizName, amount) => {
      if (!confirm(`¿Confirmar el pago de ${amount} € para "${bizName}" y activar su agente al vendedor?`)) return;
      await aroaDb.collection('businesses').doc(bizId).set({
        status: 'activo',
        approvedAt: new Date().toISOString(),
        approvedBy: userProfile.name
      }, { merge: true });
      await aroaDb.collection('payments').add({
        client: bizName,
        concept: `Activación Agente IA (${amount} €/mes)`,
        amount: amount,
        date: new Date().toISOString().slice(0, 10),
        ownerUid: currentUser.uid,
        createdAt: new Date().toISOString()
      });
      renderBusinessesTab();
    };
  }

  async function renderPaymentsTab() {
    const snap = await aroaDb.collection('payments').get();
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    mainEl.innerHTML = `
      <div class="bg-slate-900 border border-slate-800 p-4 rounded-2xl">
        <h1 class="text-base sm:text-lg font-black text-white">💳 Control de Pagos y Suscripciones</h1>
        <p class="text-xs text-slate-400">Registra los cobros de planes, franquicias y renovaciones mensuales.</p>
      </div>
      <form id="form-pay" class="bg-slate-900 border border-slate-800 p-4 rounded-2xl grid sm:grid-cols-5 gap-2.5">
        <input id="py-client" required placeholder="Cliente o Franquicia" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        <input id="py-concept" required placeholder="Concepto (ej. Plan Pro)" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        <input id="py-amount" type="number" step="0.01" required placeholder="Importe (€)" class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        <input id="py-date" type="date" required class="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white" />
        <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs">+ Registrar Pago</button>
      </form>
      <div class="space-y-2">
        ${list.length === 0 ? '<div class="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-500">Sin pagos registrados todavía.</div>' : list.map(p => `
          <div class="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div class="space-y-0.5">
              <div class="font-extrabold text-white text-sm">💳 ${p.client} — <span class="text-emerald-400">${p.amount} €</span></div>
              <div class="text-slate-400">${p.concept} • 📅 ${p.date || ''}</div>
            </div>
            <button type="button" onclick="window.delDoc('payments', '${p.id}')" class="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 font-bold">🗑️</button>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('form-pay').onsubmit = async (e) => {
      e.preventDefault();
      await aroaDb.collection('payments').add({
        client: document.getElementById('py-client').value.trim(),
        concept: document.getElementById('py-concept').value.trim(),
        amount: document.getElementById('py-amount').value,
        date: document.getElementById('py-date').value,
        ownerUid: currentUser.uid,
        createdAt: new Date().toISOString()
      });
      renderPaymentsTab();
    };
  }
  window.delDoc = async function(col, id) {
    if (!confirm('¿Eliminar este registro?')) return;
    await aroaDb.collection(col).doc(id).delete();
    renderCurrentTab();
  };
    aroaAuth.onAuthStateChanged(async (user) => {
    if (!user) {
      location.href = './index.html';
      return;
    }
    currentUser = user;
    const isSuper = (user.email || '').toLowerCase() === (window.AROA_SUPER_ADMIN_EMAIL || '').toLowerCase();
    userProfile = {
      uid: user.uid,
      email: user.email,
      name: user.email.split('@').at(0),
      role: isSuper ? 'super_admin' : 'franchise'
    };
    try {
      const snap = await aroaDb.collection('users').doc(user.uid).get();
      if (snap.exists) userProfile = snap.data();
    } catch (e) {}
    if (isSuper) userProfile.role = 'super_admin';
    const roleLabel = userProfile.role === 'super_admin' ? '👑 Super Admin' : (userProfile.role === 'franchise' ? '🏢 Franquiciado' : '🤝 Vendedor');
    badgeEl.textContent = `${roleLabel} • ${userProfile.name}`;
    renderNav();
    renderCurrentTab();
  });
})();


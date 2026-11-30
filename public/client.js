const socket = io();

let usuarioAtual = localStorage.getItem('xyz_usuario') || '';
let fotoUsuario = localStorage.getItem('xyz_foto') || null;
let chatAtual = { tipo: 'canal', alvo: 'Geral' };

const cores = ['#e1306c', '#833ab4', '#fd1d1d', '#f56040', '#0095f6', '#2ecc71'];
const corUsuario = localStorage.getItem('xyz_cor') || cores[Math.floor(Math.random() * cores.length)];
localStorage.setItem('xyz_cor', corUsuario);

// Elementos DOM
const loginScreen = document.getElementById('login-screen');
const appContainer = document.getElementById('app-container');
const inputNome = document.getElementById('input-nome');
const inputFoto = document.getElementById('input-foto');
const previewFoto = document.getElementById('preview-foto');
const btnEntrar = document.getElementById('btn-entrar');
const erroLogin = document.getElementById('erro-login');
const perfilNome = document.getElementById('perfil-nome');
const perfilAvatar = document.getElementById('perfil-avatar');
const tituloConversa = document.getElementById('titulo-conversa');
const subtituloConversa = document.getElementById('subtitulo-conversa');
const headerAvatar = document.getElementById('header-avatar');
const mensagensLista = document.getElementById('mensagens');
const formChat = document.getElementById('form-chat');
const mensagemInput = document.getElementById('mensagem');
const listaUsuarios = document.getElementById('lista-usuarios');

// Preenche dados salvos anteriormente
if (usuarioAtual) {
  inputNome.value = usuarioAtual;
}
if (fotoUsuario) {
  previewFoto.innerHTML = `<img src="${fotoUsuario}" alt="Perfil" />`;
}

// Função para redimensionar a imagem escolhida para 150x150px (fica leve e rápida)
function processarImagem(file, callback) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const tamanho = 150;
      canvas.width = tamanho;
      canvas.height = tamanho;
      const ctx = canvas.getContext('2d');

      // Recorte central quadrado igual foto de perfil
      const minLado = Math.min(img.width, img.height);
      const sx = (img.width - minLado) / 2;
      const sy = (img.height - minLado) / 2;

      ctx.drawImage(img, sx, sy, minLado, minLado, 0, 0, tamanho, tamanho);
      callback(canvas.toDataURL('image/jpeg', 0.8));
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

// Quando o usuário escolhe uma foto no computador/celular
inputFoto.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  processarImagem(file, (base64) => {
    fotoUsuario = base64;
    localStorage.setItem('xyz_foto', base64);
    previewFoto.innerHTML = `<img src="${base64}" alt="Perfil" />`;
  });
});

// Helper para montar HTML do avatar (Foto ou Letra Inicial)
function montarConteudoAvatar(nome, foto) {
  if (foto) {
    return `<img src="${foto}" alt="${nome}" />`;
  }
  return nome.charAt(0).toUpperCase();
}

// 1. Entrar no Direct
function entrarNoChat() {
  const nome = inputNome.value.trim();
  if (!nome) {
    erroLogin.style.display = 'block';
    return;
  }

  erroLogin.style.display = 'none';
  usuarioAtual = nome;
  localStorage.setItem('xyz_usuario', nome);

  perfilNome.textContent = nome;
  perfilAvatar.innerHTML = montarConteudoAvatar(nome, fotoUsuario);
  if (!fotoUsuario) perfilAvatar.style.background = corUsuario;

  loginScreen.style.display = 'none';
  appContainer.style.display = 'flex';

  socket.emit('registrar usuario', {
    nome: usuarioAtual,
    cor: corUsuario,
    foto: fotoUsuario
  });
  mensagemInput.focus();
}

btnEntrar.addEventListener('click', entrarNoChat);
inputNome.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    entrarNoChat();
  }
});

// 2. Renderizar mensagem na tela com foto de perfil
function renderizarMensagem(dados) {
  const ehMinha = dados.de.toLowerCase() === usuarioAtual.toLowerCase();
  const li = document.createElement('li');
  li.className = `msg-wrapper ${ehMinha ? 'minha' : 'outra'}`;

  const textoSeguro = dados.mensagem.replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const avatarHtml = montarConteudoAvatar(dados.de, dados.foto);

  li.innerHTML = `
    ${!ehMinha ? `<div class="mini-avatar" style="background:${dados.cor}">${avatarHtml}</div>` : ''}
    <div class="msg-content">
      <span class="msg-sender">${dados.de}</span>
      <div class="bubble">${textoSeguro}</div>
      <span class="msg-time">${dados.hora}</span>
    </div>
  `;

  mensagensLista.appendChild(li);
  mensagensLista.scrollTop = mensagensLista.scrollHeight;
}

// 3. Carregar histórico salvo
socket.on('carregar historico', ({ tipo, alvo, mensagens }) => {
  if (chatAtual.tipo !== tipo || chatAtual.alvo !== alvo) return;

  mensagensLista.innerHTML = '';
  mensagens.forEach((msg) => renderizarMensagem(msg));
});

// 4. Atualizar lista de pessoas para Mensagens Privadas
socket.on('lista usuarios', (usuarios) => {
  const colegas = usuarios.filter((u) => u.nome.toLowerCase() !== usuarioAtual.toLowerCase());

  if (colegas.length === 0) {
    listaUsuarios.innerHTML = '<li class="empty-users">Aguardando colegas entrarem...</li>';
    return;
  }

  listaUsuarios.innerHTML = '';
  colegas.forEach((colega) => {
    const ativo = chatAtual.tipo === 'privado' && chatAtual.alvo === colega.nome ? 'active' : '';
    const li = document.createElement('li');
    li.className = `channel-item ${ativo}`;
    li.setAttribute('data-tipo', 'privado');
    li.setAttribute('data-alvo', colega.nome);

    const avatarHtml = montarConteudoAvatar(colega.nome, colega.foto);

    li.innerHTML = `
      <div class="story-ring">
        <div class="story-avatar" style="background:${colega.cor}; color:#fff;">
          ${avatarHtml}
        </div>
      </div>
      <div class="channel-info">
        <h4>${colega.nome}</h4>
        <span>Conversa privada</span>
      </div>
      <div class="unread-dot"></div>
    `;

    li.addEventListener('click', () => selecionarConversa('privado', colega.nome, avatarHtml, li));
    listaUsuarios.appendChild(li);
  });
});

// 5. Trocar entre Chat Geral e Mensagens Privadas
function selecionarConversa(tipo, alvo, avatarHtml, elementoLi) {
  document.querySelectorAll('.channel-item').forEach((el) => el.classList.remove('active'));
  elementoLi.classList.add('active');
  elementoLi.classList.remove('has-unread');

  chatAtual = { tipo, alvo };
  mensagensLista.innerHTML = '';

  if (tipo === 'canal') {
    tituloConversa.textContent = '#Geral';
    subtituloConversa.innerHTML = '<span class="status-dot"></span>Todos da equipe';
    headerAvatar.innerHTML = '#';
    socket.emit('abrir canal');
  } else {
    tituloConversa.textContent = alvo;
    subtituloConversa.innerHTML = '<span class="status-dot"></span>Conversa privada';
    headerAvatar.innerHTML = avatarHtml;
    socket.emit('abrir privado', alvo);
  }
}

document.querySelector('#lista-salas .channel-item').addEventListener('click', function () {
  selecionarConversa('canal', 'Geral', '#', this);
});

// 6. Enviar mensagem
formChat.addEventListener('submit', (e) => {
  e.preventDefault();
  const texto = mensagemInput.value.trim();
  if (!texto || !usuarioAtual) return;

  if (chatAtual.tipo === 'canal') {
    socket.emit('mensagem canal', { mensagem: texto });
  } else {
    socket.emit('mensagem privada', { para: chatAtual.alvo, mensagem: texto });
  }

  mensagemInput.value = '';
});

// 7. Receber nova mensagem no Geral
socket.on('nova mensagem canal', (dados) => {
  if (chatAtual.tipo === 'canal') {
    renderizarMensagem(dados);
  }
});

// 8. Receber nova mensagem privada
socket.on('nova mensagem privada', (dados) => {
  const outroUsuario = dados.de.toLowerCase() === usuarioAtual.toLowerCase() ? dados.para : dados.de;

  if (chatAtual.tipo === 'privado' && chatAtual.alvo.toLowerCase() === outroUsuario.toLowerCase()) {
    renderizarMensagem(dados);
  } else {
    const itemLista = document.querySelector(`.channel-item[data-tipo="privado"][data-alvo="${outroUsuario}"]`);
    if (itemLista) {
      itemLista.classList.add('has-unread');
    }
  }
});
const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http, {
  maxHttpBufferSize: 5e6 // Permite envio de imagens de perfil até 5MB
});
const path = require('path');

const publicPath = path.join(process.cwd(), 'public');
app.use(express.static(publicPath));

app.get('/', (req, res) => {
  res.sendFile(path.join(publicPath, 'index.html'));
});

const usuariosOnline = {};
const todosUsuarios = {};
const historicoGeral = [];
const historicoPrivado = {};

function gerarChavePrivada(user1, user2) {
  return [user1.toLowerCase(), user2.toLowerCase()].sort().join('__');
}

io.on('connection', (socket) => {
  // 1. Registrar usuário com nome, cor e foto (Base64)
  socket.on('registrar usuario', ({ nome, cor, foto }) => {
    usuariosOnline[socket.id] = { id: socket.id, nome, cor, foto };
    todosUsuarios[nome.toLowerCase()] = { nome, cor, foto };
    socket.nomeUsuario = nome;
    socket.corAvatar = cor;
    socket.fotoAvatar = foto || null;

    io.emit('lista usuarios', Object.values(todosUsuarios));

    socket.join('Geral');
    socket.emit('carregar historico', {
      tipo: 'canal',
      alvo: 'Geral',
      mensagens: historicoGeral
    });
  });

  // 2. Abrir o Chat Geral
  socket.on('abrir canal', () => {
    socket.join('Geral');
    socket.emit('carregar historico', {
      tipo: 'canal',
      alvo: 'Geral',
      mensagens: historicoGeral
    });
  });

  // 3. Abrir mensagem privada
  socket.on('abrir privado', (nomeDestino) => {
    if (!socket.nomeUsuario) return;
    const chave = gerarChavePrivada(socket.nomeUsuario, nomeDestino);
    socket.emit('carregar historico', {
      tipo: 'privado',
      alvo: nomeDestino,
      mensagens: historicoPrivado[chave] || []
    });
  });

  // 4. Enviar mensagem no Chat Geral
  socket.on('mensagem canal', ({ mensagem }) => {
    if (!socket.nomeUsuario || !mensagem.trim()) return;

    const payload = {
      de: socket.nomeUsuario,
      cor: socket.corAvatar,
      foto: socket.fotoAvatar,
      mensagem: mensagem.trim(),
      sala: 'Geral',
      hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    };

    historicoGeral.push(payload);
    io.to('Geral').emit('nova mensagem canal', payload);
  });

  // 5. Enviar mensagem privada
  socket.on('mensagem privada', ({ para, mensagem }) => {
    if (!socket.nomeUsuario || !mensagem.trim()) return;

    const chave = gerarChavePrivada(socket.nomeUsuario, para);
    const payload = {
      de: socket.nomeUsuario,
      para,
      cor: socket.corAvatar,
      foto: socket.fotoAvatar,
      mensagem: mensagem.trim(),
      hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    };

    if (!historicoPrivado[chave]) historicoPrivado[chave] = [];
    historicoPrivado[chave].push(payload);

    Object.values(usuariosOnline).forEach((u) => {
      if (u.nome.toLowerCase() === para.toLowerCase() || u.nome.toLowerCase() === socket.nomeUsuario.toLowerCase()) {
        io.to(u.id).emit('nova mensagem privada', payload);
      }
    });
  });

  socket.on('disconnect', () => {
    delete usuariosOnline[socket.id];
  });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT} - http://localhost:${PORT}`);
});
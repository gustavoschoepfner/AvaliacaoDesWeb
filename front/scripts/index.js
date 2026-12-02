const API_PRODUTOS = "http://localhost:3000/api/v1/produto";
const API_MOVIMENTACOES = "http://localhost:3000/api/v1/movimentacao";

function mostrarMensagem(texto, erro = false, elementoId = "resultadoProduto") {
  const elemento = document.getElementById(elementoId);
  elemento.textContent = texto;
  elemento.className = erro ? "feedback error" : "feedback success";
}

async function lerJson(response) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "A solicitação não foi concluída.");
  return data;
}

async function cadastrarProduto() {
  const produto = document.getElementById("novoProduto").value.trim();
  const qtdInicial = document.getElementById("estoqueInicial").value;
  const responsavel = document.getElementById("responsavelCadastro").value.trim();

  if (!produto || !responsavel) {
    mostrarMensagem("Informe o nome do produto e o responsável.", true, "resultadoCadastro");
    return;
  }

  try {
    const response = await fetch(API_PRODUTOS, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ produto, qtdInicial, responsavel }),
    });
    const data = await lerJson(response);

    mostrarMensagem(data.message, false, "resultadoCadastro");
    document.getElementById("novoProduto").value = "";
    document.getElementById("estoqueInicial").value = "0";
    document.getElementById("responsavelCadastro").value = "";
    await buscarTodos();
  } catch (erro) {
    mostrarMensagem(erro.message || "Não foi possível conectar ao servidor.", true, "resultadoCadastro");
  }
}

async function registrarMovimentacao() {
  const produtoId = document.getElementById("produtoMovimentacao").value;
  const tipomov = document.getElementById("tipoMovimentacao").value;
  const qtd = document.getElementById("quantidadeMovimentacao").value;
  const responsavel = document.getElementById("responsavelMovimentacao").value.trim();

  if (!produtoId || !tipomov || !qtd || !responsavel) {
    mostrarMensagem("Preencha todos os campos da movimentação.", true, "resultadoMovimentacao");
    return;
  }

  try {
    const response = await fetch(API_MOVIMENTACOES, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ produtoId, tipomov, qtd, responsavel }),
    });
    const data = await lerJson(response);

    mostrarMensagem(data.message, false, "resultadoMovimentacao");
    document.getElementById("tipoMovimentacao").value = "";
    document.getElementById("quantidadeMovimentacao").value = "";
    document.getElementById("responsavelMovimentacao").value = "";
    await buscarTodos();
  } catch (erro) {
    mostrarMensagem(erro.message || "Não foi possível conectar ao servidor.", true, "resultadoMovimentacao");
  }
}

async function buscarTodos() {
  try {
    const [respostaProdutos, respostaMovimentacoes] = await Promise.all([
      fetch(API_PRODUTOS),
      fetch(API_MOVIMENTACOES),
    ]);
    const [dadosProdutos, dadosMovimentacoes] = await Promise.all([
      lerJson(respostaProdutos),
      lerJson(respostaMovimentacoes),
    ]);

    renderizarProdutos(dadosProdutos.produtos);
    renderizarMovimentacoes(dadosMovimentacoes.movimentacoes);
    renderizarEstoque(dadosProdutos.produtos, dadosMovimentacoes.movimentacoes);
  } catch (erro) {
    mostrarMensagem(erro.message || "Não foi possível carregar os produtos.", true);
  }
}

function preencherProdutos(selectId, produtos) {
  const select = document.getElementById(selectId);
  const produtoSelecionado = select.value;
  select.replaceChildren();

  const opcaoInicial = document.createElement("option");
  opcaoInicial.value = "";
  opcaoInicial.textContent = "Selecione um produto";
  select.appendChild(opcaoInicial);

  produtos.forEach((produto) => {
    const opcao = document.createElement("option");
    opcao.value = produto.id;
    opcao.textContent = `${produto.id} — ${produto.nome} (estoque: ${produto.estoque})`;
    select.appendChild(opcao);
  });

  select.value = produtoSelecionado;
}

function renderizarProdutos(produtos) {
  preencherProdutos("produtoMovimentacao", produtos);
  preencherProdutos("produtoMovimentacaoEditada", produtos);
}

function criarCelula(valor) {
  const celula = document.createElement("td");
  celula.textContent = valor;
  return celula;
}

function renderizarMovimentacoes(movimentacoes) {
  const log = document.getElementById("logMovimentacoes");
  log.replaceChildren();

  [...movimentacoes].reverse().forEach((movimentacao) => {
    const linha = document.createElement("tr");
    const data = movimentacao.data
      ? new Date(movimentacao.data).toLocaleString("pt-BR")
      : "Data indisponível";

    [
      data,
      movimentacao.id,
      movimentacao.produtoId,
      movimentacao.produto,
      movimentacao.tipomov,
      movimentacao.qtd,
      movimentacao.responsavel,
    ].forEach((valor) => linha.appendChild(criarCelula(valor)));
    log.appendChild(linha);
  });

  document.getElementById("logVazio").hidden = movimentacoes.length > 0;
}

function renderizarEstoque(produtos, movimentacoes) {
  const tabela = document.getElementById("tabelaEstoque");
  tabela.replaceChildren();
  const totais = new Map(
    produtos.map((produto) => [produto.id, { entradas: 0, saidas: 0 }]),
  );

  movimentacoes.forEach((movimentacao) => {
    const total = totais.get(movimentacao.produtoId);
    if (!total) return;

    const tipo = String(movimentacao.tipomov).normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const quantidade = Number(movimentacao.qtd) || 0;
    if (tipo === "entrada") total.entradas += quantidade;
    if (tipo === "saida") total.saidas += quantidade;
  });

  [...produtos]
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .forEach((produto) => {
      const total = totais.get(produto.id);
      const linha = document.createElement("tr");
      [
        produto.id,
        produto.nome,
        total.entradas,
        total.saidas,
        Math.abs(produto.estoque) < 1e-9 ? 0 : produto.estoque,
      ].forEach((valor) => linha.appendChild(criarCelula(valor)));
      tabela.appendChild(linha);
    });

  document.getElementById("estoqueVazio").hidden = produtos.length > 0;
}

function lerIdProduto() {
  const id = document.getElementById("idProduto").value.trim();
  if (!id) {
    mostrarMensagem("Informe o ID do produto.");
    return null;
  }
  return id;
}

function lerIdMovimentacao() {
  const id = document.getElementById("idMovimentacao").value.trim();
  if (!id) {
    mostrarMensagem("Informe o ID da movimentação.", true, "resultadoEdicaoMovimentacao");
    return null;
  }
  return id;
}

async function buscarProduto() {
  const id = lerIdProduto();
  if (!id) return;

  try {
    const data = await lerJson(await fetch(`${API_PRODUTOS}/${encodeURIComponent(id)}`));
    const produto = data.produto;
    document.getElementById("nomeProdutoEditado").value = produto.nome;
    mostrarMensagem(`ID: ${produto.id} | Produto: ${produto.nome} | Estoque: ${produto.estoque}`);
  } catch (erro) {
    mostrarMensagem(erro.message || "Não foi possível conectar ao servidor.", true);
  }
}

async function atualizarNomeProduto() {
  const id = lerIdProduto();
  if (!id) return;
  const nome = document.getElementById("nomeProdutoEditado").value.trim();
  if (!nome) {
    mostrarMensagem("Informe o novo nome do produto.", true);
    return;
  }

  try {
    const response = await fetch(`${API_PRODUTOS}/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome }),
    });
    const data = await lerJson(response);
    mostrarMensagem(data.message);
    await buscarTodos();
  } catch (erro) {
    mostrarMensagem(erro.message || "Não foi possível conectar ao servidor.", true);
  }
}

async function excluirProduto() {
  const id = lerIdProduto();
  if (!id) return;

  try {
    const data = await lerJson(await fetch(`${API_PRODUTOS}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }));
    mostrarMensagem(data.message);
    document.getElementById("idProduto").value = "";
    document.getElementById("nomeProdutoEditado").value = "";
    await buscarTodos();
  } catch (erro) {
    mostrarMensagem(erro.message || "Não foi possível conectar ao servidor.", true);
  }
}

async function buscarMovimentacao() {
  const id = lerIdMovimentacao();
  if (!id) return;

  try {
    const data = await lerJson(await fetch(`${API_MOVIMENTACOES}/${encodeURIComponent(id)}`));
    const movimentacao = data.movimentacao;
    const produtoSelect = document.getElementById("produtoMovimentacaoEditada");
    const produtoAtivo = Array.from(produtoSelect.options)
      .some(opcao => opcao.value === String(movimentacao.produtoId));
    if (!produtoAtivo) {
      mostrarMensagem(
        "O produto foi excluído; esta movimentação histórica não pode ser alterada.",
        true,
        "resultadoEdicaoMovimentacao",
      );
      return;
    }

    produtoSelect.value = movimentacao.produtoId;
    document.getElementById("tipoMovimentacaoEditada").value = movimentacao.tipomov;
    document.getElementById("quantidadeMovimentacaoEditada").value = movimentacao.qtd;
    document.getElementById("responsavelMovimentacaoEditada").value = movimentacao.responsavel;
    mostrarMensagem(
      `Movimentação ${movimentacao.id} carregada para edição.`,
      false,
      "resultadoEdicaoMovimentacao",
    );
  } catch (erro) {
    mostrarMensagem(erro.message || "Não foi possível conectar ao servidor.", true, "resultadoEdicaoMovimentacao");
  }
}

async function atualizarMovimentacao() {
  const id = lerIdMovimentacao();
  if (!id) return;

  const produtoId = document.getElementById("produtoMovimentacaoEditada").value;
  const tipomov = document.getElementById("tipoMovimentacaoEditada").value;
  const qtd = document.getElementById("quantidadeMovimentacaoEditada").value;
  const responsavel = document.getElementById("responsavelMovimentacaoEditada").value.trim();
  if (!produtoId || !tipomov || !qtd || !responsavel) {
    mostrarMensagem("Preencha todos os campos da movimentação.", true, "resultadoEdicaoMovimentacao");
    return;
  }

  try {
    const response = await fetch(`${API_MOVIMENTACOES}/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ produtoId, tipomov, qtd, responsavel }),
    });
    const data = await lerJson(response);
    mostrarMensagem(data.message, false, "resultadoEdicaoMovimentacao");
    await buscarTodos();
  } catch (erro) {
    mostrarMensagem(
      erro.message || "Não foi possível conectar ao servidor.",
      true,
      "resultadoEdicaoMovimentacao",
    );
  }
}

async function excluirMovimentacao() {
  const id = lerIdMovimentacao();
  if (!id) return;

  try {
    const data = await lerJson(await fetch(`${API_MOVIMENTACOES}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }));
    mostrarMensagem(data.message, false, "resultadoEdicaoMovimentacao");
    document.getElementById("idMovimentacao").value = "";
    document.getElementById("produtoMovimentacaoEditada").value = "";
    document.getElementById("tipoMovimentacaoEditada").value = "";
    document.getElementById("quantidadeMovimentacaoEditada").value = "";
    document.getElementById("responsavelMovimentacaoEditada").value = "";
    await buscarTodos();
  } catch (erro) {
    mostrarMensagem(
      erro.message || "Não foi possível conectar ao servidor.",
      true,
      "resultadoEdicaoMovimentacao",
    );
  }
}

buscarTodos();

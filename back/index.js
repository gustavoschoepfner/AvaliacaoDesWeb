import express from 'express'
import db from './repository/index.js'
import cors from 'cors'

const app = express()
app.use(express.json())
app.use(cors())

function normalizarTipoMovimentacao(tipo) {
    const tipoNormalizado = String(tipo ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()

    if (tipoNormalizado === "entrada") return "Entrada"
    if (tipoNormalizado === "saida") return "Saída"
    return null
}

function impactoMovimentacao(movimentacao) {
    const quantidade = Number(movimentacao.qtd)
    if (normalizarTipoMovimentacao(movimentacao.tipomov) === "Entrada") return quantidade
    if (normalizarTipoMovimentacao(movimentacao.tipomov) === "Saída") return -quantidade
    return 0
}

function calcularEstoque(produtoId) {
    return db.movimentacoes.reduce((saldo, movimentacao) => {
        if (movimentacao.produtoId !== produtoId) return saldo
        return saldo + impactoMovimentacao(movimentacao)
    }, 0)
}

function serializarProduto(produto) {
    return { ...produto, estoque: calcularEstoque(produto.id) }
}

function chaveProduto(nome) {
    return String(nome ?? "").trim().toLocaleLowerCase("pt-BR")
}

let proximoProdutoId = 1
let proximaMovimentacaoId = 1

// Cadastrar um novo produto com estoque inicial

app.post("/api/v1/produto", (req, res) => {
    const nome = String(req.body?.produto ?? "").trim()
    const responsavel = String(req.body?.responsavel ?? "").trim()
    const estoqueInicial = Number(req.body?.qtdInicial ?? 0)

    if (!nome || !responsavel)
        return res.status(400).send({ message: "É necessário enviar o produto e o responsável." })

    if (!Number.isFinite(estoqueInicial) || estoqueInicial < 0)
        return res.status(400).send({ message: "O estoque inicial deve ser zero ou maior." })

    if (db.produtos.some(item => chaveProduto(item.nome) === chaveProduto(nome)))
        return res.status(409).send({ message: "Já existe um produto com esse nome." })

    const produto = { id: proximoProdutoId++, nome }
    db.produtos.push(produto)

    if (estoqueInicial > 0) {
        db.movimentacoes.push({
            id: proximaMovimentacaoId++,
            produtoId: produto.id,
            produto: produto.nome,
            tipomov: "Entrada",
            qtd: estoqueInicial,
            responsavel,
            data: new Date().toISOString(),
        })
    }

    res.status(201).send({
        message: `Produto cadastrado com sucesso. ID: ${produto.id}`,
        produto: serializarProduto(produto),
    })
})

// Buscar todos os produtos cadastrados

app.get("/api/v1/produto", (req, res) => {
    res.send({ produtos: db.produtos.map(serializarProduto) })
})

// Buscar um produto pelo ID

app.get("/api/v1/produto/:id", (req, res) => {
    const produto = db.produtos.find(item => String(item.id) === req.params.id)

    if (!produto)
        return res.status(404).send({ message: "Produto não encontrado." })

    res.send({ produto: serializarProduto(produto) })
})

app.put("/api/v1/produto/:id", (req, res) => {
    const produto = db.produtos.find(item => String(item.id) === req.params.id)

    if (!produto)
        return res.status(404).send({ message: "Produto não encontrado." })

    const nome = String(req.body?.nome ?? "").trim()
    if (!nome)
        return res.status(400).send({ message: "Informe o novo nome do produto." })

    if (db.produtos.some(item =>
        item.id !== produto.id && chaveProduto(item.nome) === chaveProduto(nome)
    )) {
        return res.status(409).send({ message: "Já existe um produto com esse nome." })
    }

    produto.nome = nome
    db.movimentacoes
        .filter(movimentacao => movimentacao.produtoId === produto.id)
        .forEach(movimentacao => {
            movimentacao.produto = nome
        })

    res.send({ message: "Nome do produto atualizado com sucesso.", produto: serializarProduto(produto) })
})

// Excluir um produto pelo ID

app.delete("/api/v1/produto/:id", (req, res) => {
    const index = db.produtos.findIndex(item => String(item.id) === req.params.id)

    if (index === -1)
        return res.status(404).send({ message: "Produto não encontrado." })

    const produto = db.produtos[index]
    if (calcularEstoque(produto.id) > 1e-9)
        return res.status(409).send({ message: "Não é possível excluir um produto com estoque disponível." })

    db.produtos.splice(index, 1)
    res.send({ message: "Produto excluído com sucesso." })
})

// Buscar todas as movimentações de produtos

app.get("/api/v1/movimentacao", (req, res) => {
    res.send({ movimentacoes: db.movimentacoes })
})

app.get("/api/v1/movimentacao/:id", (req, res) => {
    const movimentacao = db.movimentacoes.find(
        item => String(item.id) === req.params.id
    )

    if (!movimentacao)
        return res.status(404).send({ message: "Movimentação não encontrada." })

    res.send({ movimentacao })
})

// Registrar uma movimentação de entrada ou saída de um produto

app.post("/api/v1/movimentacao", (req, res) => {
    const produtoId = Number(req.body?.produtoId)
    const tipoMovimentacao = normalizarTipoMovimentacao(req.body?.tipomov)
    const quantidade = Number(req.body?.qtd)
    const responsavel = String(req.body?.responsavel ?? "").trim()

    if (!Number.isSafeInteger(produtoId) || !tipoMovimentacao || !responsavel)
        return res.status(400).send({ message: "Selecione um produto, tipo e responsável." })

    if (!Number.isFinite(quantidade) || quantidade <= 0)
        return res.status(400).send({ message: "A quantidade deve ser um número maior que zero." })

    const produto = db.produtos.find(item => item.id === produtoId)
    if (!produto)
        return res.status(404).send({ message: "Produto não encontrado." })

    if (tipoMovimentacao === "Saída") {
        const estoqueDisponivel = calcularEstoque(produtoId)
        if (quantidade > estoqueDisponivel + 1e-9) {
            return res.status(409).send({
                message: `Estoque insuficiente. Disponível: ${Math.max(0, estoqueDisponivel)}.`,
            })
        }
    }

    const movimentacao = {
        id: proximaMovimentacaoId++,
        produtoId: produto.id,
        produto: produto.nome,
        tipomov: tipoMovimentacao,
        qtd: quantidade,
        responsavel,
        data: new Date().toISOString(),
    }
    db.movimentacoes.push(movimentacao)

    res.status(201).send({
        message: "Movimentação registrada com sucesso.",
        movimentacao,
        estoque: calcularEstoque(produtoId),
    })
})

app.put("/api/v1/movimentacao/:id", (req, res) => {
    const movimentacao = db.movimentacoes.find(
        item => String(item.id) === req.params.id
    )

    if (!movimentacao)
        return res.status(404).send({ message: "Movimentação não encontrada." })

    const produtoOriginal = db.produtos.find(item => item.id === movimentacao.produtoId)
    if (!produtoOriginal)
        return res.status(409).send({ message: "O produto foi excluído; a movimentação histórica não pode ser alterada." })

    const produtoId = Number(req.body?.produtoId)
    const tipoMovimentacao = normalizarTipoMovimentacao(req.body?.tipomov)
    const quantidade = Number(req.body?.qtd)
    const responsavel = String(req.body?.responsavel ?? "").trim()

    if (!Number.isSafeInteger(produtoId) || !tipoMovimentacao || !responsavel)
        return res.status(400).send({ message: "Selecione um produto, tipo e responsável." })

    if (!Number.isFinite(quantidade) || quantidade <= 0)
        return res.status(400).send({ message: "A quantidade deve ser um número maior que zero." })

    const produto = db.produtos.find(item => item.id === produtoId)
    if (!produto)
        return res.status(404).send({ message: "Produto não encontrado." })

    const atualizada = {
        ...movimentacao,
        produtoId,
        produto: produto.nome,
        tipomov: tipoMovimentacao,
        qtd: quantidade,
        responsavel,
    }
    const estoqueAnterior = calcularEstoque(movimentacao.produtoId)
        - impactoMovimentacao(movimentacao)
    const estoqueNovo = (movimentacao.produtoId === produtoId
        ? estoqueAnterior
        : calcularEstoque(produtoId)) + impactoMovimentacao(atualizada)

    if (estoqueNovo < -1e-9 || (movimentacao.produtoId !== produtoId && estoqueAnterior < -1e-9)) {
        return res.status(409).send({ message: "A alteração deixaria o estoque de um produto negativo." })
    }

    Object.assign(movimentacao, atualizada)
    res.send({ message: "Movimentação atualizada com sucesso.", movimentacao })
})

app.delete("/api/v1/movimentacao/:id", (req, res) => {
    const index = db.movimentacoes.findIndex(
        item => String(item.id) === req.params.id
    )

    if (index === -1)
        return res.status(404).send({ message: "Movimentação não encontrada." })

    const movimentacao = db.movimentacoes[index]
    const produto = db.produtos.find(item => item.id === movimentacao.produtoId)
    if (!produto)
        return res.status(409).send({ message: "O produto foi excluído; a movimentação histórica não pode ser removida." })

    const estoqueAposExclusao = calcularEstoque(movimentacao.produtoId)
        - impactoMovimentacao(movimentacao)

    if (estoqueAposExclusao < -1e-9)
        return res.status(409).send({ message: "A exclusão deixaria o estoque negativo." })

    db.movimentacoes.splice(index, 1)
    res.send({ message: "Movimentação excluída com sucesso." })
})

// Ligar o servidor na porta 3000

app.listen(3000, () => {
    console.log("servidor rodando na porta 3000")
})

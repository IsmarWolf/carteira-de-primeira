#!/usr/bin/env python3
"""
Carteira de Primeira — converte o arquivo 'Perguntas' (texto do Banco Nacional de Questões)
em data/questions.json + data/questions.js, enriquecendo cada questão com
"cena_pixel" e "legenda_visual" por classificação automática de palavras-chave.

Uso:  python3 tools/build_questions.py  [caminho_do_txt]
"""
import json, re, sys, unicodedata, os
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'Perguntas')

FOOTER = 'CNH do Brasil - Ministério dos Transportes'
Q_RE = re.compile(r'^l \((Fácil|Intermediário|Difícil)\)\s*(\d+)\.\s*(.*)$')
MOD_RE = re.compile(r'^MÓDULO (\d+) - (.+)$')
PARTE_RE = re.compile(r'^PARTE (\d+) - (.+)$')


def norm(s):
    s = unicodedata.normalize('NFD', s.lower())
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn')


def join(parts):
    t = ' '.join(p.strip() for p in parts if p.strip())
    t = re.sub(r'\s+', ' ', t).strip()
    return t


def parse(path):
    text = open(path, encoding='utf-8').read().replace('\r', '')
    parte, modulo, modulos = 1, None, {}
    qs, cur, state = [], None, None

    def close():
        if not cur:
            return
        c = join(cur['_c'])
        c = re.sub(r'\s*3$', '', c).strip()
        q = {
            'id': f"p{cur['parte']}-m{cur['modulo']}-q{cur['numero']}",
            'parte': cur['parte'], 'modulo': cur['modulo'], 'numero': cur['numero'],
            'dificuldade': cur['dificuldade'],
            'pergunta': join(cur['_q']),
            'placa_id': cur.get('placa_id'),
            'placas': cur.get('placas', []),
            'correta': c,
            'comentario': join(cur['_m']),
            'incorretas': [join(w) for w in cur['_w'] if join(w)],
        }
        qs.append(q)

    for raw in text.split('\n'):
        line = raw.strip()
        if not line or line.startswith(FOOTER):
            continue
        m = PARTE_RE.match(line)
        if m:
            parte = int(m.group(1)); continue
        m = MOD_RE.match(line)
        if m:
            modulo = int(m.group(1)); modulos[modulo] = m.group(2).strip(); continue
        m = Q_RE.match(line)
        if m:
            close()
            cur = {'parte': parte, 'modulo': modulo, 'dificuldade': m.group(1), 'numero': int(m.group(2)),
                   '_q': [m.group(3)], '_c': [], '_m': [], '_w': []}
            state = 'q'; continue
        if cur is None:
            continue
        if line.startswith('Código da placa:'):
            cods = [c.strip() for c in re.split(r'\s+e\s+|,', line.split(':', 1)[1].strip()) if c.strip()]
            cur['placas'] = cods; cur['placa_id'] = cods[0]; continue
        if line.startswith('Alternativa correta:'):
            state = 'c'; cur['_c'].append(line.split(':', 1)[1]); continue
        if line.startswith('Comentário:'):
            state = 'm'; cur['_m'].append(line.split(':', 1)[1]); continue
        if line.startswith('Respostas incorretas'):
            state = 'w'; continue
        if state == 'w' and line.startswith('7 '):
            cur['_w'].append([line[2:]]); continue
        {'q': cur['_q'], 'c': cur['_c'], 'm': cur['_m']}.get(state, cur['_w'][-1] if cur['_w'] else cur['_m']).append(line)
    close()
    return qs, modulos


# ---------------- classificação de cena ----------------
ACOES = [  # (acao, palavras-chave) — só vale se aparecer NA PERGUNTA (ou alternativa correta)
    ('primeiros_socorros', ['socorr', 'vitima', 'ferid', 'sinistro', 'acidente', 'samu', 'hemorrag', 'desmai', 'colisao', 'atropel']),
    ('mecanica_motor', ['motor$', 'oleo', 'pneu', 'freio$', 'freios$', 'bateria', 'arrefec', 'radiador', 'limpador', 'palheta', 'pane', 'superaquec', 'embreagem', 'amortecedor', 'suspensao do veiculo', 'estepe', 'triangulo', 'capo', 'temperatura do motor']),
    ('sinal_vermelho', ['semaforo', 'sinal vermelho', 'luz vermelha', 'sinal amarelo', 'luz amarela', 'avancar o sinal']),
    ('pedestre_faixa', ['pedestre', 'faixa de travessia', 'travessia', 'escolar', 'crianca', 'ciclista', 'bicicleta', 'cadeirante']),
    ('ultrapassagem_proibida', ['ultrapass', 'linha continua', 'faixa continua', 'contramao']),
    ('estacionado_irregular', ['estacion', 'guia rebaixada', 'garagem', 'vaga ', 'calcada', 'fila dupla']),
    ('preferencia_direita', ['preferencia', 'cruzamento', 'rotatoria', 'intersec', 'convers', 'virar', 'retorno', 'mudar de faixa', 'ceder passagem']),
    ('velocidade_alta', ['velocidade', 'aquaplan', 'radar', 'km/h', 'derrap', 'pista molhada', 'curva', 'freada brusca', 'distancia de seguimento']),
]
TEMAS = [  # quando a pergunta não descreve uma cena de rua
    ('alcool', ['alcool', 'bebida', 'embriag', 'bafometro', 'etilometro', 'droga', 'substancia psicoativa']),
    ('celular', ['celular', 'mensagem', 'telefone', 'fone de ouvido', 'distrac', 'notifica']),
    ('sono', ['sono', 'cansaco', 'fadiga', 'cochil', 'descanso']),
    ('socorro', ['socorr', 'vitima', 'samu', '192', '193', 'ferimento', 'kit']),
    ('ambiente', ['ambiente', 'poluic', 'emissao', 'ruido', 'fumaca preta', 'lixo', 'reciclag', 'ecolog', 'sustentav']),
    ('multa', ['infracao', 'multa', 'pontos', 'penalidade', 'suspens', 'cassac', 'advertencia', 'apreens', 'remoc', 'gravissima', 'grave', 'recurso', 'autuac']),
    ('documento', ['habilitac', 'cnh', 'permissao', 'licenciamento', 'crlv', 'documento', 'registro', 'categoria', 'exame', 'renovac', 'placa de identificac', 'emplacamento']),
    ('veiculo', ['manutenc', 'revis', 'equipamento obrigatorio', 'cinto', 'airbag', 'cadeirinha', 'farol', 'lanterna', 'painel', 'retrovisor', 'combustivel']),
]
DESC_TEMA = {'alcool': 'Álcool e direção não combinam', 'celular': 'Celular ao volante', 'sono': 'Sono e cansaço na direção',
             'socorro': 'Kit de primeiros socorros', 'ambiente': 'Trânsito e meio ambiente', 'multa': 'Auto de infração e penalidades',
             'documento': 'Carteira de habilitação e documentos', 'veiculo': 'Equipamentos e cuidados com o veículo', 'geral': 'Cidadania no trânsito'}
VIAS = [
    ('rotatoria', ['rotatoria', 'circulo', 'r-33', 'a-12']),
    ('area_escolar', ['escola', 'escolar', 'crianca', 'a-33']),
    ('calcada_garagem', ['guia rebaixada', 'garagem', 'calcada', 'estacion', 'vaga']),
    ('rodovia_dupla', ['pista dupla', 'duplicada', 'pista dividida', 'faixas no mesmo sentido', 'mais de uma faixa', 'a-42', 'autoestrada', 'via de transito rapido']),
    ('rodovia_simples', ['rodovia', 'estrada', 'acostamento', 'ultrapass', 'viagem', 'curva', 'serra', 'aclive', 'declive', 'animal']),
    ('cruzamento', ['cruzamento', 'semaforo', 'esquina', 'intersec', 'convers', 'virar', 'faixa de pedestre', 'urbana', 'cidade', 'rua']),
]
CLIMAS = [
    ('chuva', ['chuva', 'chuvos', 'molhad', 'aquaplan', 'alagad', 'temporal', 'palheta', 'limpador']),
    ('neblina', ['neblina', 'nevoeiro', 'cerracao', 'fumaca', 'baixa visibilidade', 'poeira']),
    ('noite', ['noite', 'noturn', 'farol alto', 'farol baixo', 'iluminac', 'escuro', 'ofusca', 'luz baixa', 'luz alta', 'sono', 'cansaco']),
]
DEFAULT_VIA = {
    'ultrapassagem_proibida': 'rodovia_simples', 'velocidade_alta': 'rodovia_simples', 'mecanica_motor': 'rodovia_simples',
    'primeiros_socorros': 'rodovia_simples', 'pedestre_faixa': 'cruzamento', 'sinal_vermelho': 'cruzamento',
    'estacionado_irregular': 'calcada_garagem', 'preferencia_direita': 'cruzamento', 'transito_livre': 'cruzamento',
}
DESC_ACAO = {
    'ultrapassagem_proibida': 'Carro azul ultrapassando sobre faixa contínua',
    'preferencia_direita': 'Dois carros disputando a preferência',
    'estacionado_irregular': 'Carro estacionado em local proibido',
    'pedestre_faixa': 'Pedestre atravessando na faixa com carros parados',
    'sinal_vermelho': 'Semáforo vermelho com carro avançando',
    'velocidade_alta': 'Carro vermelho em alta velocidade',
    'mecanica_motor': 'Carro com pane no acostamento, capô aberto e triângulo',
    'primeiros_socorros': 'Colisão com vítima recebendo socorro',
    'transito_livre': 'Trânsito fluindo normalmente',
}
DESC_VIA = {'cruzamento': 'no cruzamento', 'rodovia_simples': 'em rodovia de pista simples', 'rodovia_dupla': 'em rodovia de pista dupla',
            'rotatoria': 'na rotatória', 'area_escolar': 'em frente à escola', 'calcada_garagem': 'em frente a uma garagem'}
DESC_CLIMA = {'sol': '', 'chuva': ', sob chuva', 'neblina': ', com neblina', 'noite': ', à noite'}

PLACA_VIA = {'A-12': 'rotatoria', 'R-33': 'rotatoria', 'A-33a': 'area_escolar', 'A-33b': 'area_escolar', 'R-6a': 'calcada_garagem',
             'R-6b': 'calcada_garagem', 'R-6c': 'calcada_garagem', 'A-42a': 'rodovia_dupla', 'A-42b': 'rodovia_dupla', 'A-42c': 'rodovia_dupla',
             'R-7': 'rodovia_simples', 'R-1': 'cruzamento', 'R-2': 'cruzamento', 'A-14': 'cruzamento', 'A-6': 'cruzamento'}
PLACA_ACAO = {'R-7': 'ultrapassagem_proibida', 'R-19': 'velocidade_alta', 'R-6a': 'estacionado_irregular', 'R-6c': 'estacionado_irregular',
              'R-6b': 'estacionado_irregular', 'A-32a': 'pedestre_faixa', 'A-32b': 'pedestre_faixa', 'A-33a': 'pedestre_faixa',
              'A-33b': 'pedestre_faixa', 'A-14': 'sinal_vermelho', 'R-2': 'preferencia_direita', 'R-1': 'preferencia_direita',
              'A-12': 'preferencia_direita', 'R-33': 'preferencia_direita', 'R-29': 'pedestre_faixa', 'R-34': 'pedestre_faixa', 'R-44': 'pedestre_faixa'}


def first_match(table, text):
    for key, words in table:
        if any(re.search(r'(?<![a-z0-9])' + re.escape(w.rstrip('$')) + (r'(?![a-z0-9])' if w.endswith('$') else ''), text) for w in words):
            return key
    return None


# ---------- regras v3: cena só quando a PERGUNTA descreve a situação; senão, ilustração do tema ----------
NEG = re.compile(r'\b(sem|nao ha|nao tem|nenhum[a]?)\s+(placa de pare|placa|semaforo|sinalizacao|sinal)( (nem|ou) (placa de pare|semaforo|placa))*')

REGRAS = [  # (tipo, valor, regex) — ordem = prioridade; 'cena:' exige match na pergunta
    ('tema', 'placas_regra', r'placas? (de )?(regulamentac|advertenc|indicac|azu|verde|marro|branca|educativ|servic)|formato (circular|triangular|octogonal)|forma octogonal|formato .*placa|borda vermelha|fundo vermelho|letras brancas|placa .?pare|placa .?sentido proibido|sentido proibido|hierarquia (entre|da) sina|tipos de placa|cores? das placas|vagas? exclusivas?'),
    ('tema', 'sinalizacao', r'^(?!.*ultrapass).*(sinalizacao horizontal|pinturas? no (chao|pavimento)|ler o chao|faixas pintadas|linhas? (amarela|branca|dupla|continua|seccionada|tracejada|de bordo|horizontais)|duas linhas amarelas|linhas duplas|zebrad|zebra\b|setas (pintadas|de convergencia)|canalizac|marcas? de canal|marcacoes|faixas tracejadas)'),
    ('tema', 'placa_veiculo', r'placa (traseira|dianteira)|placas? (externas?|de identificac)|identificados formalmente|emplacamento|transferencia|novo proprietario|carro usado|registro (do|da transferencia)'),
    ('tema', 'documento', r'categoria [abcde]\b|\bcategoria\b|habilitac|\bcnh\b|permissao para dirigir|\bppd\b|licenca de aprendizagem|exame (teorico|pratico|medico)|renovac|autoescola|instrutor de autoescola'),
    ('tema', 'multa', r'notificac|ler (a|toda)s? .*multa|pagar a multa|multa antecipad|pontos na|pontuac|\bpontos\b|reincident|advertencia por escrito|recurso|defesa previa|\bjari\b|cassac'),
    ('tema', 'alcool', r'alcool|bebid|embriag|bafometro|etilometro|latinha|drogas?\b|substancia psicoativa'),
    ('tema', 'sono', r'\bsono\b|sonolen|cansac|fadiga|cochil|micro-?sono|bocej|olhos pesados|descans'),
    ('tema', 'celular', r'celular|mensagem|smartphone|fone de ouvido|tela do (gps|celular)'),
    ('tema', 'veiculo', r'cinto|cadeirinha|retencao infantil|bebe conforto|assento de elevacao|airbag|objetos soltos'),
    ('tema', 'ambiente', r'descarte|poluic|meio ambiente|ambiental|emissao de|\blixo\b|lata|reciclag|fumaca preta|ruido excessivo'),
    ('tema', 'trem', r'\btrem\b|ferrea|ferrovia|passagem de nivel|cruz de santo andre'),
    ('tema', 'emergencia', r'sirene|veiculos? de emergencia|ambulancia|viatura|socorro com luz'),
    ('tema', 'agente', r'agente de transito|agentes de transito|gestos? do agente|apito|blitz'),
    ('tema', 'obras', r'\bobras?\b|sinalizac(ao|oes) (provisoria|temporaria)|cor laranja|\bcones?\b|dispositivos auxiliares'),
    ('tema', 'onibus', r'onibus|faixa exclusiva|transporte coletivo'),
    ('tema', 'motorista', r'espelho|retrovisor|encosto|apoio de cabeca|calcado|postura|ajuste do banco|roupas largas|segurar o volante'),
    ('tema', 'buzina', r'buzina'),
    ('tema', 'animais', r'animais|\banimal\b'),
    ('cena', 'primeiros_socorros', r'vitima|socorr|ferid|fratur|queimad|samu|\b19[23]\b|sinistro|acidente|colisao|colidi|bate[ru]? (no|em|o)|batida|atropel|capacete da vitima|cabos eletricos|pegando fogo'),
    ('tema', 'moto', r'motociclista|motocicleta|\bmoto\b|motoneta|ciclomotor|garupa|capacete|corredor entre'),
    ('tema', 'ciclista', r'ciclista|bicicleta|ciclovia|ciclofaixa|ciclo'),
    ('cena', 'mecanica_motor', r'\bpneus?\b|bateria|arrefec|radiador|oleo do motor|nivel do oleo|\bcapo\b|\bpane\b|superaquec|palheta|limpador|\bfreios?\b|estepe|triangulo|macaco|para-brisa|amortecedor|pastilha'),
    ('cena', 'sinal_vermelho', r'semaforo|sinal vermelho|luz vermelha|luz amarela|sinal amarelo|sinal verde|luz verde|vermelho intermitente'),
    ('cena', 'pedestre_faixa', r'faixa de pedestre|atravess|travessia|pedestre|escola|alunos|crianc'),
    ('cena', 'rotatoria', r'rotatoria'),
    ('cena', 'curva', r'\bcurvas?\b|centrifuga|serra\b|sinuos'),
    ('cena', 'ultrapassagem_proibida', r'ultrapass(ar|agem|ando|ou)\b(?! (o|a) (limite|velocidade))|linha continua|faixa continua|faixa dupla|linha dupla'),
    ('cena', 'estacionado_irregular', r'estacion|guia rebaixada|fila dupla|sobre a calcada|\bvaga\b|parar na contramao|carga e descarga|embarque|afastad[oa] (da guia|do meio-fio)|parada rapida|parado no meio da rua|parar em locais proibidos|parada de um veiculo'),
    ('cena', 'preferencia_direita', r'cruzamento|intersec|preferencia de passagem|de a preferencia|tem preferencia|conversao|convert|virar a (esquerda|direita)|\bretorno\b|mudar de faixa|mudanca de faixa'),
    ('cena', 'distancia', r'distancia (de seguimento|segura|de seguranca|minima|do veiculo)|freada brusca|frenagem|tempo de reacao|veiculo da frente|carro da frente|colado'),
    ('cena', 'velocidade_alta', r'velocidade|aquaplan|\bkm/h\b|radar|derrap|pista molhada|chuva|neblina|nevoeiro|farol|farois|\bnoite\b'),
    ('cena', 'vias', r'faixa de aceleracao|varias faixas|multiplas faixas|faixas? da (esquerda|direita)|via arterial|via coletora|via local|vias? urbanas?|rodovia|estrada|pista de rolamento|perdeu a saida|lado da pista|ser ultrapassado|mudar de direcao|\bseta\b'),
    ('tema', 'multa', r'infrac|multa|penalidade|gravissima|\bgrave\b|suspens|apreens|remoc|autuac|crime'),
    ('tema', 'veiculo', r'manutenc|revisao|equipamento|luzes|lanterna|retrovisor|combustivel|licenciamento|crlv|documento do veiculo|placa traseira|emplacamento|vistoria'),
]
REGRAS = [(t, v, re.compile(r)) for t, v, r in REGRAS]

DESC_TEMA.update({'moto': 'Motocicleta na via', 'ciclista': 'Ciclista na via', 'trem': 'Passagem de nível com trem',
    'placas': 'Exemplos de placas', 'indicacao': 'Placa de indicação', 'sinalizacao': 'Sinalização horizontal (pintura no chão)',
    'placa_veiculo': 'Placa de identificação do veículo', 'obras': 'Obras na via com sinalização temporária laranja',
    'onibus': 'Faixa exclusiva e ponto de ônibus', 'emergencia': 'Veículo de emergência com sirene e os carros abrindo passagem',
    'agente': 'Agente de trânsito orientando o cruzamento', 'motorista': 'Posição do motorista: volante, espelhos e retrovisor',
    'buzina': 'Uso da buzina', 'animais': 'Animal atravessando a pista'})
DESC_ACAO.update({
    'curva': 'Carro reduzindo antes da curva', 'distancia': 'Carros mantendo distância segura na mesma faixa',
    'velocidade_alta': 'Carro em alta velocidade', 'sinal_vermelho': 'Cruzamento com semáforo',
    'preferencia_direita': 'Cruzamento: quem tem a preferência passa primeiro', 'pedestre_faixa': 'Pedestre atravessando na faixa com os carros parados',
    'primeiros_socorros': 'Local de sinistro com vítima sendo atendida', 'mecanica_motor': 'Carro com problema mecânico parado no acostamento',
    'estacionado_irregular': 'Carro estacionado em local proibido', 'ultrapassagem_proibida': 'Ultrapassagem sobre faixa contínua',
    'transito_livre': 'Trânsito fluindo normalmente',
})
DESC_VIA.update({'curva': 'em uma curva de rodovia'})
PLACA_VIA.update({'A-1a': 'curva', 'A-1b': 'curva', 'A-2a': 'curva', 'A-2b': 'curva', 'A-3a': 'curva', 'A-3b': 'curva', 'A-4a': 'curva', 'A-4b': 'curva', 'A-5a': 'curva', 'A-5b': 'curva'})
PLACA_ACAO.update({'A-1a': 'curva', 'A-1b': 'curva', 'A-2a': 'curva', 'A-2b': 'curva', 'A-3a': 'curva', 'A-3b': 'curva', 'A-4a': 'curva', 'A-4b': 'curva', 'A-5a': 'curva', 'A-5b': 'curva', 'A-14': 'sinal_vermelho', 'A-15': 'preferencia_direita'})


# nomes oficiais das placas, lidos do PlacasCTB.js (para achar placas citadas pelo nome)
NOMES_PLACAS = {}
try:
    _js = open(os.path.join(ROOT, 'PlacasCTB.js'), encoding='utf-8').read()
    for _c, _n in re.findall(r"'([A-Z]{1,3}-\d+[a-z]?)': '([^']+)'", _js):
        NOMES_PLACAS[norm(_n)] = _c
except OSError:
    pass


def classify(q):
    tq = NEG.sub(' ', norm(q['pergunta']))
    tc = NEG.sub(' ', norm(q['correta']))
    placa = q.get('placa_id')
    cena = None
    if placa:  # pergunta de placa: cena neutra coerente com a placa (a placa aparece em destaque)
        acao = PLACA_ACAO.get(placa, 'transito_livre')
        via = PLACA_VIA.get(placa) or ('rodovia_simples' if placa.startswith('A-') else 'cruzamento')
        if acao == 'rotatoria': acao, via = 'preferencia_direita', 'rotatoria'
        cena = {'tipo_via': via, 'clima': 'sol', 'placa_id': placa, 'acao_veiculos': acao}
    else:
        achado = None
        for tipo, val, rx in REGRAS:
            if rx.search(tq):
                achado = (tipo, val); break
        if not achado:  # pergunta curta/genérica: a alternativa correta só define TEMA, nunca cena
            for tipo, val, rx in REGRAS:
                if tipo == 'tema' and rx.search(tc):
                    achado = (tipo, val); break
        if achado and achado[1] == 'vias':
            via = 'rodovia_dupla' if re.search(r'faixas|rodovia|aceleracao|ultrapassado|saida', tq) else ('rodovia_simples' if 'estrada' in tq else 'cruzamento')
            achado = ('cena_pronta', {'tipo_via': via, 'clima': 'sol', 'placa_id': None, 'acao_veiculos': 'transito_livre'})
        if achado and achado[0] == 'cena_pronta':
            cena = achado[1]
        elif achado and achado[1] == 'placas_regra':
            t = tq
            if re.search(r'laranja|tempor|obras|cone|dispositivos', t): cena = {'tema': 'obras'}
            elif re.search(r'verde', t): cena = {'tema': 'indicacao', 'cor': 'verde'}
            elif re.search(r'azu|servic', t): cena = {'tema': 'indicacao', 'cor': 'azul'}
            elif re.search(r'marro', t): cena = {'tema': 'indicacao', 'cor': 'marrom'}
            elif re.search(r'branca|educativ|nome da via', t): cena = {'tema': 'indicacao', 'cor': 'branca'}
            elif re.search(r'indicac', t): cena = {'tema': 'indicacao', 'cor': 'verde'}
            elif re.search(r'vaga|idos|deficien', t): cena = {'tema': 'placas', 'exemplos': ['DEF-01', 'R-6b']}
            elif re.search(r'sentido proibido', t): cena = {'tema': 'placas', 'exemplos': ['R-3']}
            elif re.search(r'triangular invertid|de a preferencia', t): cena = {'tema': 'placas', 'exemplos': ['R-2']}
            elif re.search(r'pare|octogonal|fundo vermelho|letras brancas', t): cena = {'tema': 'placas', 'exemplos': ['R-1']}
            elif re.search(r'advertenc|losango|amarel', t): cena = {'tema': 'placas', 'exemplos': ['A-18', 'A-14', 'A-35']}
            elif re.search(r'hierarquia', t): cena = {'tema': 'placas', 'exemplos': ['R-19', 'A-14', 'R-1']}
            else: cena = {'tema': 'placas', 'exemplos': ['R-19', 'R-6a', 'R-7']}
            cena['placa_id'] = None
        elif achado and achado[1] == 'sinalizacao':
            t = tq
            tipo = ('mista' if re.search(r'uma continua e (outra|uma) tracejada|continua e outra', t) else
                    'dupla' if re.search(r'dupla|duas linhas amarelas|linhas duplas', t) else
                    'tracejada' if re.search(r'tracejad|seccionad', t) else
                    'zebrada' if 'zebr' in t else
                    'canalizacao' if 'canaliz' in t else
                    'setas' if 'seta' in t else
                    'bordo' if 'bordo' in t else 'geral')
            cena = {'tema': 'sinalizacao', 'tipo': tipo, 'placa_id': None}
        elif achado and achado[0] == 'cena':
            acao = achado[1]
            via = 'cruzamento'
            if acao == 'rotatoria': acao, via = 'preferencia_direita', 'rotatoria'
            elif acao == 'curva': via = 'curva'
            elif acao in ('ultrapassagem_proibida', 'mecanica_motor', 'primeiros_socorros', 'distancia'): via = 'rodovia_simples'
            elif acao == 'velocidade_alta': via = 'rodovia_dupla' if re.search(r'rodovia|estrada|pista dupla', tq) else 'rodovia_simples'
            elif acao == 'estacionado_irregular': via = 'calcada_garagem'
            elif acao == 'pedestre_faixa' and re.search(r'escola|crianc', tq): via = 'area_escolar'
            elif acao == 'sinal_vermelho' and re.search(r'escola', tq): via = 'area_escolar'
            clima = 'sol'
            if re.search(r'chuv|molhad|aquaplan|alagad', tq): clima = 'chuva'
            elif re.search(r'neblina|nevoeiro|cerracao', tq): clima = 'neblina'
            elif re.search(r'\bnoite|noturn|farol|farois|escuro', tq): clima = 'noite'
            if acao == 'velocidade_alta' and clima in ('noite', 'neblina') and not re.search(r'velocidade|km/h|radar', tq):
                acao = 'transito_livre'
            cena = {'tipo_via': via, 'clima': clima, 'placa_id': None, 'acao_veiculos': acao}
            if acao == 'ultrapassagem_proibida':
                cena['faixa'] = 'continua' if re.search(r'proibid|continua|dupla|curva|ponte|tunel|nao (e|sera) permitid|perigos|sem visibilidade|aclive', tq) else 'tracejada'
            if acao == 'sinal_vermelho':
                cena['infracao'] = bool(re.search(r'avanc|furar|fura |passar no vermelho|ultrapassar o sinal|desrespeit', tq))
                cena['semaforo'] = 'off' if re.search(r'apagad|desligad|intermitente|piscando', tq) else 'green' if ('verde' in tq and 'vermelh' not in tq) else 'yellow' if ('amarel' in tq and 'vermelh' not in tq) else 'red'
        else:
            cena = {'tema': achado[1] if achado else 'geral', 'placa_id': None}
    if 'tema' in cena:
        leg = DESC_TEMA[cena['tema']]
        if cena['tema'] == 'indicacao': leg = {'verde': 'Placa verde de destino e distância', 'azul': 'Placa azul de serviços', 'marrom': 'Placa marrom de atrativo turístico', 'branca': 'Placas brancas: nome da via e mensagem educativa'}[cena['cor']]
        if cena['tema'] == 'sinalizacao': leg = {'dupla': 'Linha dupla contínua amarela no centro da pista', 'mista': 'Linha dupla: uma contínua e uma tracejada', 'tracejada': 'Linhas tracejadas no centro e entre as faixas', 'zebrada': 'Área zebrada entre os sentidos', 'canalizacao': 'Marcas de canalização separando os fluxos', 'setas': 'Setas pintadas no pavimento indicando o movimento', 'bordo': 'Linhas de bordo nas laterais da pista', 'geral': 'Faixas, linhas de bordo e faixa de pedestres pintadas no chão'}[cena['tipo']]
    else:
        leg = DESC_ACAO[cena['acao_veiculos']] + ' ' + DESC_VIA[cena['tipo_via']] + DESC_CLIMA[cena['clima']]
        if cena['acao_veiculos'] == 'ultrapassagem_proibida' and cena.get('faixa') == 'tracejada':
            leg = 'Ultrapassagem em trecho com faixa tracejada ' + DESC_VIA[cena['tipo_via']] + DESC_CLIMA[cena['clima']]
        if cena['acao_veiculos'] == 'sinal_vermelho':
            leg = {'red': 'Semáforo vermelho com carro parado na faixa de retenção', 'green': 'Semáforo verde no cruzamento', 'yellow': 'Semáforo amarelo no cruzamento', 'off': 'Cruzamento com semáforo apagado'}[cena.get('semaforo', 'red')]
            if cena.get('infracao'): leg += ' e um carro avançando o sinal'
        if cena['acao_veiculos'] == 'velocidade_alta' and cena['clima'] == 'chuva':
            leg = 'Carro rápido na pista molhada, com risco de aquaplanagem ' + DESC_VIA[cena['tipo_via']]
    if placa == 'R-19':
        m = re.search(r'(\d{2,3})\s*km/h', norm(q['pergunta'] + ' ' + q['correta']))
        cena['placa_valor'] = int(m.group(1)) if m else 80
    q['cena_pixel'] = cena
    q['legenda_visual'] = leg
    # placas citadas pelo nome entre aspas (ex.: "Trânsito de pedestres" e "Passagem sinalizada de pedestres")
    lista = list(q.get('placas') or ([placa] if placa else []))
    for trecho in re.findall(r'[“"\'‘]([^”"\'’]{4,80})[”"\'’]', q['pergunta']):
        cod = NOMES_PLACAS.get(norm(trecho).strip(' .'))
        if cod and cod not in lista: lista.append(cod)
    q['placas'] = lista[:3]
    if not placa and lista and 'tema' in cena and cena['tema'] == 'placas':
        cena['exemplos'] = lista[:3]
    elif not placa and lista:
        q['placa_id'] = lista[0]
    q['placa_em_destaque'] = bool(placa) and bool(re.search(r'placa (acima|abaixo)|essa placa|esta placa|desta placa|dessa placa|como (a|esta) (figura|placa)', norm(q['pergunta'])))
    return q


def main():
    qs, mods = parse(SRC)
    for q in qs:
        classify(q)
    bad = [q['id'] for q in qs if len(q['incorretas']) != 3 or not q['correta']]
    out = {'modulos': {str(k): v for k, v in mods.items()}, 'questoes': qs}
    os.makedirs(os.path.join(ROOT, 'data'), exist_ok=True)
    with open(os.path.join(ROOT, 'data', 'questions.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    with open(os.path.join(ROOT, 'data', 'questions.js'), 'w', encoding='utf-8') as f:
        f.write('window.DETRAN_DATA = ' + json.dumps(out, ensure_ascii=False) + ';\n')
    print('questões:', len(qs), '| com placa:', sum(1 for q in qs if q['placa_id']), '| fora do padrão (≠3 incorretas):', len(bad), bad[:10])
    print('cenas:', Counter(q['cena_pixel'].get('acao_veiculos') or 'tema:' + q['cena_pixel']['tema'] for q in qs).most_common())


if __name__ == '__main__':
    main()

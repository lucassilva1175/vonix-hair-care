/** Painel "Resultados reais": tipos, limites e textos que a tela e o servidor dividem. */

export type Papel = "operador" | "revisor" | "administrador";
export type Situacao =
  "rascunho" | "em_revisao" | "aprovado" | "publicado" | "rejeitado" | "arquivado" | "retirado";
export const NOME_SITUACAO: Record<Situacao, string> = {
  rascunho: "Rascunho",
  em_revisao: "Em revisão",
  aprovado: "Aprovado",
  publicado: "Publicado",
  rejeitado: "Rejeitado",
  arquivado: "Arquivado",
  retirado: "Retirado",
};
export const NOME_PAPEL: Record<Papel, string> = {
  operador: "Operador",
  revisor: "Revisor",
  administrador: "Administrador",
};
export const O_QUE_FAZ: Record<Papel, string> = {
  operador: "Envia, importa e organiza. Não aprova.",
  revisor: "Aprova, publica e cuida das autorizações.",
  administrador: "Tudo, mais retiradas, destaques e acessos.",
};
export const NOME_ESTADO: Record<string, string> = {
  aguardando_envio: "Envio incompleto",
  na_fila: "Falta converter",
  processando: "Convertendo",
  pronto: "Pronto",
  erro: "Com erro",
  recusado: "Recusado",
};

export const LIMITES = { fotoMB: 25, videoMB: 50, videoMin: 5, juntos: 3, porVez: 200 };
export const ACEITOS = ".jpg,.jpeg,.png,.webp,.mp4,.mov";
export const COPIAS = {
  foto: ["capa-320", "capa-640", "capa-960", "cheia"],
  video: ["capa-320", "capa-640", "capa-960", "video"],
} as const;

export type ArquivoDoItem = {
  id: number;
  papel: string;
  formato: "foto" | "video";
  estado: string;
  erro: string;
  nome: string;
  duracao: number | null;
  largura: number | null;
  altura: number | null;
  usos: number;
  mini?: string;
  cheia?: string;
};
export type Item = {
  id: string;
  chave: string | null;
  formato: "foto" | "video";
  tipo: string;
  situacao: Situacao;
  motivo: string;
  vinculo: string;
  legenda: string;
  alt: string;
  destaque: boolean;
  prioridade: number;
  bloqueios: string[];
  versao: number;
  proposta: boolean;
  publicadoEm: string | null;
  criadoEm: string;
  impedimentos: string[];
  autoria: string | null;
  antigo: {
    ocorrencias?: { destino?: string; texto?: string; ordem?: number }[];
    inconsistencias?: string[];
  } | null;
  autorizacao: { id: number; referencia: string; situacao: string; validade: string | null } | null;
  etiquetas: { grupo: string; valor: string }[];
  produtos: { slug: string; uso: "usado" | "apresentado"; confirmado: boolean }[];
  arquivos: ArquivoDoItem[];
};
export type Ficha = Item & {
  relato: string;
  transcricao: string;
  tempoUso: string;
  parValidado: boolean;
  parProva: string;
  foco: [number, number];
  capaId: number | null;
  anotacao: string;
  propostaDados: Record<string, unknown> | null;
  propostaPor: string;
  autoriaFicha: { chave: string; nome: string; credito: string; anonima: boolean } | null;
  historico: {
    em: string;
    quem: string;
    acao: string;
    motivo: string;
    mudancas: Record<string, unknown>;
  }[];
};
export type Totais = {
  publicacoes: Partial<Record<Situacao, number>>;
  arquivos: Record<string, number>;
  noAr: number;
  aprovadasNaSemana: number;
  propostas: number;
  vencendo: number;
  bytes: number;
  bytesCopias: number;
};
export type Autorizacao = {
  id: number;
  referencia: string;
  situacao: "pendente" | "valida" | "revogada";
  obtidaEm: string | null;
  responsavel: string;
  pessoas: string;
  canais: string[];
  validade: string | null;
  nome: boolean;
  restricoes: string;
  direitos: boolean;
  versao: number;
  publicacoes: number;
};
export type RespostaLote = { id: string; ok: boolean; erros: string[] }[];
export type LinhaImportada = {
  linha: number;
  chave: string;
  resultado: "importada" | "vinculada" | "pendente" | "erro";
  motivo: string;
  id: string | null;
};
export type Envio = {
  id: number;
  estado: string;
  novo: boolean;
  publicacoes: string[];
  envios: Record<string, string>;
};

/** Motivos que o banco e a planilha devolvem em código curto. */
const MOTIVO: Record<string, string> = {
  sem_arquivo: "Sem foto nem vídeo ligado.",
  arquivo_pendente: "O arquivo ainda não está pronto.",
  par_incompleto:
    "Antes e depois precisa de uma foto de cada lado e da prova de que é a mesma pessoa e a mesma sequência.",
  vinculo_desconhecido: "Falta dizer qual é a relação da pessoa com a Vonix.",
  sem_texto_alternativo: "Falta a descrição da imagem para quem não enxerga.",
  sem_origem: "Falta dizer se é cliente, profissional ou afiliada.",
  bloqueada: "Tem um bloqueio marcado (conteúdo sensível, menor de idade, titularidade ou música).",
  sem_autorizacao: "Sem autorização registrada.",
  autorizacao_pendente: "A autorização ainda não foi comprovada.",
  autorizacao_revogada: "A autorização foi revogada.",
  autorizacao_vencida: "A autorização venceu.",
  autorizacao_sem_site: "A autorização não inclui o site.",
  direitos_nao_revisados: "Falta conferir imagem das pessoas, conteúdo de terceiros e música.",
  situacao: "Esta ação não vale para a situação atual.",
  retirada: "Já foi retirada. Só um administrador pode restaurar.",
  precisa_revisao:
    "Já foi aprovada: mude uma por vez, que vira um pedido de mudança para o revisor.",
  nao_achei: "Não encontrei este registro.",
  conflito:
    "Outra pessoa mudou esta publicação enquanto você editava. Abra de novo para ver como ficou.",
  sem_permissao: "O seu acesso não permite esta ação.",
  falta_motivo: "Escreva o motivo.",
  destaque_inapto:
    'Só entra em destaque o que está no ar e marcado como "pode ir para a página inicial".',
  destaques_invalidos: "São no máximo seis, sem repetir.",
  autorizacao_incompleta:
    "Para valer, a autorização precisa de data, responsável, pessoas retratadas e pelo menos um canal.",
  referencia_repetida: "Já existe uma autorização com esta referência.",
  autorizacao_inexistente: "Esta autorização não existe.",
  autorizacao_a_ligar: "A planilha citou uma autorização: quem revisa precisa ligar.",
  arquivo_retirado:
    "Este arquivo foi retirado da galeria e não pode voltar por envio nem por planilha.",
  retirada_nao_volta: "Foi retirada da galeria. Não volta por importação.",
  nome_repetido: "Já existe uma pessoa com este nome.",
  arquivo_nao_carregou: "O arquivo sumiu da pasta de mídia. Envie de novo.",
  formato_a_converter:
    "O navegador não toca este formato. Rode o conversor ou envie em MP4 (H.264).",
  arquivo_disfarcado: "O conteúdo não é uma foto nem um vídeo aceito.",
  arquivo_grande: "O arquivo passa do limite.",
  envio_incompleto: "O envio não terminou. Envie o mesmo arquivo de novo para continuar.",
  chave_invalida: "A chave_externa está vazia ou tem símbolo que não pode.",
  chave_repetida_na_planilha: "Esta chave aparece mais de uma vez na planilha.",
  falta_arquivo: "Falta o nome do arquivo.",
  arquivo_nao_pode_ser_endereco: "Use só o nome do arquivo já enviado, sem link nem pasta.",
  grupo_invalido: "O nome do grupo tem símbolo que não pode.",
  tipo_invalido:
    "Tipo desconhecido. Use resultado, aplicacao, comparacao, recebido, embalagem ou outro.",
  papel_invalido: "No papel_no_par use antes, depois ou deixe vazio.",
  vinculo_invalido:
    "No vinculo_comercial use nenhum, afiliada, recebido, afiliada_recebido ou pago.",
  ordem_invalida: "A ordem precisa ser um número de 0 a 999.",
  escopo_invalido: "Nos escopos use site, redes ou anuncios.",
  validade_invalida: "Data inválida. Use 2027-12-31 ou 31/12/2027.",
  texto_grande: "Texto grande demais no campo",
  produto_desconhecido: "Produto que não está no catálogo:",
  objetivo_desconhecido: "Objetivo que a loja não usa:",
  textura_desconhecido: "Tipo de cabelo que a loja não usa:",
  origem_desconhecido: "Origem desconhecida:",
  arquivo_nao_encontrado: "Arquivo ainda não enviado:",
  arquivo_nao_pronto: "Arquivo enviado, mas ainda não está pronto:",
  arquivo_ambiguo: "Há mais de um arquivo com este nome. Use o checksum:",
  autorizacao_a_comprovar: "A autorização foi citada, mas ainda não está comprovada.",
  produto_a_confirmar: "O produto veio da grade antiga e precisa ser confirmado.",
  ja_existia: "Já estava na galeria. Nada mudou.",
  completada: "Já existia e foi completada com o que faltava.",
  mesmo_grupo: "Faz parte da mesma publicação de outra linha.",
  nao_gravou: "O banco recusou esta linha.",
  falta_coluna: "A planilha precisa ter pelo menos as colunas chave_externa e arquivo.",
  planilha_vazia: "A planilha não tem nenhuma linha.",
  planilha_grande: "A planilha passa do limite de 2.000 linhas.",
  aspas_abertas: "Há aspas abertas que não fecham na planilha.",
  banco_sem_tabelas:
    "O banco ainda não tem as tabelas da galeria. Rode o arquivo supabase/resultados.sql.",
  banco_falhou: "O banco não respondeu. Tente de novo.",
  pasta_falhou: "A pasta de mídia não respondeu. Tente de novo.",
  dados_invalidos: "Algum campo veio com valor inválido.",
};
export const motivo = (codigo: string) =>
  codigo
    .split(",")
    .filter(Boolean)
    .map((c) => {
      const [k = "", ...v] = c.split(":");
      return `${MOTIVO[k] ?? k}${v.length ? ` ${v.join(":")}` : ""}`;
    })
    .join(" ");

export const ACOES_NOME: Record<string, string> = {
  criar: "criou",
  editar: "editou",
  completar: "completou pela planilha",
  propor_mudanca: "pediu mudança",
  descartar_proposta: "descartou o pedido de mudança",
  enviar_revisao: "mandou para revisão",
  aprovar: "aprovou",
  publicar: "publicou",
  despublicar: "tirou do ar",
  rejeitar: "rejeitou",
  arquivar: "arquivou",
  retirar: "retirou",
  restaurar: "restaurou para revisão",
  autorizar: "ligou à autorização",
};

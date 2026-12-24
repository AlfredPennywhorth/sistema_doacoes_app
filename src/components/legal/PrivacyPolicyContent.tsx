import React from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";

export const PrivacyPolicyContent = () => {
  const supportEmail = process.env.EXPO_PUBLIC_SUPPORT_EMAIL;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Política de Privacidade</Text>

      <Text style={styles.text}>
        O Sistema de Doações tem como finalidade conectar pessoas interessadas
        em doar a pessoas em necessidade. Ao utilizar o aplicativo, você
        concorda com a coleta e o uso das suas informações conforme estabelecido
        nesta política.
      </Text>

      <Text style={styles.heading}>1. Dados Coletados</Text>
      <Text style={styles.bullet}>
        - <Text style={styles.bold}>Dados Pessoais</Text>: Nome, e-mail e
        telefone informados durante o cadastro.
      </Text>
      <Text style={styles.bullet}>
        - <Text style={styles.bold}>Conteúdo Gerado</Text>: Títulos, descrições
        e fotos de doações publicadas.
      </Text>
      <Text style={styles.bullet}>
        - <Text style={styles.bold}>Avisos no Aparelho (opcional)</Text>: Se
        você ativar os avisos na aba Pedidos, guardamos a assinatura técnica
        de notificação do seu aparelho para avisar quando aparecer uma doação
        que pode atender ao seu pedido. A notificação não leva endereço nem
        telefone. Desativar os avisos ou excluir a conta apaga essa
        assinatura; a entrega é feita pelo serviço de notificações do seu
        navegador (Google, Apple ou Mozilla).
      </Text>
      <Text style={styles.bullet}>
        - <Text style={styles.bold}>Localização</Text>:
      </Text>
      <Text style={styles.subBullet}>
        - <Text style={styles.bold}>Aproximada</Text>: As coordenadas públicas
        exibidas no mapa limitam-se ao nível de precisão de bairro/região.
      </Text>
      <Text style={styles.subBullet}>
        - <Text style={styles.bold}>Exata</Text>: O endereço residencial só é
        solicitado durante a publicação de uma doação para retirada no local,
        ficando isolado e restrito apenas a usuários com reservas confirmadas
        ou administradores.
      </Text>

      <Text style={styles.heading}>2. Serviços de Terceiros e APIs</Text>
      <Text style={styles.text}>Utilizamos os seguintes serviços:</Text>
      <Text style={styles.bullet}>
        - <Text style={styles.bold}>BrasilAPI e ViaCEP</Text>: Para busca de
        endereços através do CEP.
      </Text>
      <Text style={styles.bullet}>
        - <Text style={styles.bold}>IBGE</Text>: Para carregamento de estados e
        cidades do Brasil.
      </Text>
      <Text style={styles.bullet}>
        - <Text style={styles.bold}>OpenStreetMap / Nominatim</Text>: Apenas
        consultado no servidor (Edge Function) para converter endereços em
        coordenadas, sem vínculo direto com o perfil.
      </Text>
      <Text style={styles.bullet}>
        - <Text style={styles.bold}>DiceBear</Text>: Geração de avatares
        automáticos.
      </Text>
      <Text style={styles.bullet}>
        - <Text style={styles.bold}>Google Maps</Text>: Para a renderização do
        mapa no dispositivo móvel.
      </Text>
      <Text style={styles.bullet}>
        - <Text style={styles.bold}>Supabase</Text>: Nosso provedor de
        autenticação e banco de dados em nuvem.
      </Text>

      <Text style={styles.heading}>3. Finalidade e Retenção</Text>
      <Text style={styles.text}>
        Os dados são mantidos enquanto a conta estiver ativa. Ao excluir a
        conta, removemos os dados pessoais, pedidos, reservas, itens e imagens
        vinculadas ao usuário. Dados sensíveis (como endereço de retirada
        privado) são protegidos via RLS (Row Level Security) e restritos apenas
        a partes envolvidas na doação.
      </Text>

      <Text style={styles.heading}>4. Exclusão de Conta</Text>
      <Text style={styles.text}>
        Você pode solicitar a exclusão da sua conta a qualquer momento na tela
        de <Text style={styles.bold}>Configurações</Text> do aplicativo, ou
        externamente através do nosso site de exclusão. A exclusão removerá
        dados pessoais, imagens submetidas e informações privadas.
      </Text>

      <Text style={styles.heading}>5. Contato</Text>
      <Text style={styles.text}>
        Em caso de dúvidas ou para exercer seus direitos, entre em contato
        através do e-mail oficial do projeto:
      </Text>
      {supportEmail ? (
        <Text
          style={styles.link}
          onPress={() => Linking.openURL(`mailto:${supportEmail}`)}
        >
          {supportEmail}
        </Text>
      ) : (
        <Text style={styles.text}>
          E-mail de contato não configurado neste ambiente.
        </Text>
      )}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 20,
    backgroundColor: "#fff",
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#003366",
    marginBottom: 20,
  },
  heading: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#1e293b",
    marginTop: 20,
    marginBottom: 10,
  },
  text: {
    fontSize: 15,
    color: "#475569",
    lineHeight: 22,
  },
  bullet: {
    fontSize: 15,
    color: "#475569",
    lineHeight: 22,
    marginTop: 6,
  },
  subBullet: {
    fontSize: 15,
    color: "#475569",
    lineHeight: 22,
    marginTop: 6,
    marginLeft: 16,
  },
  bold: {
    fontWeight: "bold",
    color: "#1e293b",
  },
  link: {
    fontSize: 15,
    color: "#0284c7",
    fontWeight: "bold",
    marginTop: 5,
    textDecorationLine: "underline",
  },
});

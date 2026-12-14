export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      avaliacoes: {
        Row: {
          comentario: string
          criado_em: string
          email: string | null
          id: string
          ip_hash: string | null
          nome: string
          nota: number
          slug: string
          status: string
        }
        ComputedFields: never
        Insert: {
          comentario: string
          criado_em?: string
          email?: string | null
          id?: string
          ip_hash?: string | null
          nome: string
          nota: number
          slug: string
          status?: string
        }
        Update: {
          comentario?: string
          criado_em?: string
          email?: string | null
          id?: string
          ip_hash?: string | null
          nome?: string
          nota?: number
          slug?: string
          status?: string
        }
        Relationships: []
      }
      jornada_passos: {
        Row: {
          caminho: string | null
          criado_em: string
          id: number
          pedido: string | null
          produto: string | null
          tipo: string
          utm: NonNullable<Json>
          valor: number | null
          visitante: string | null
        }
        ComputedFields: never
        Insert: {
          caminho?: string | null
          criado_em?: string
          id?: never
          pedido?: string | null
          produto?: string | null
          tipo: string
          utm?: NonNullable<Json>
          valor?: number | null
          visitante?: string | null
        }
        Update: {
          caminho?: string | null
          criado_em?: string
          id?: never
          pedido?: string | null
          produto?: string | null
          tipo?: string
          utm?: NonNullable<Json>
          valor?: number | null
          visitante?: string | null
        }
        Relationships: []
      }
      jornada_pedidos: {
        Row: {
          atualizado_em: string
          comprador: string | null
          criado_em: string
          forma: string | null
          itens: NonNullable<Json>
          pedido: string
          situacao: string
          utm: NonNullable<Json>
          valor: number | null
          visitante: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          comprador?: string | null
          criado_em?: string
          forma?: string | null
          itens?: NonNullable<Json>
          pedido: string
          situacao: string
          utm?: NonNullable<Json>
          valor?: number | null
          visitante?: string | null
        }
        Update: {
          atualizado_em?: string
          comprador?: string | null
          criado_em?: string
          forma?: string | null
          itens?: NonNullable<Json>
          pedido?: string
          situacao?: string
          utm?: NonNullable<Json>
          valor?: number | null
          visitante?: string | null
        }
        Relationships: []
      }
      loja_ligacoes: {
        Row: {
          atualizado_em: string
          dados: NonNullable<Json>
          nome: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          dados: NonNullable<Json>
          nome: string
        }
        Update: {
          atualizado_em?: string
          dados?: NonNullable<Json>
          nome?: string
        }
        Relationships: []
      }
      recuperar_vendas: {
        Row: {
          atualizado_em: string
          chave: string
          criado_em: string
          forma: string
          frete: number | null
          motivo: string
          nome: string
          pedido: string | null
          produto: string
          situacao: string
          valor: number | null
          visitante: string | null
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          chave: string
          criado_em?: string
          forma?: string
          frete?: number | null
          motivo?: string
          nome: string
          pedido?: string | null
          produto?: string
          situacao: string
          valor?: number | null
          visitante?: string | null
          whatsapp: string
        }
        Update: {
          atualizado_em?: string
          chave?: string
          criado_em?: string
          forma?: string
          frete?: number | null
          motivo?: string
          nome?: string
          pedido?: string | null
          produto?: string
          situacao?: string
          valor?: number | null
          visitante?: string | null
          whatsapp?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

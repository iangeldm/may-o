use ratatui::style::Color;

/// Los colores de la TUI. Mismos papeles que el `theme.ts` del `mayo` de
/// TypeScript: la conversación manda, el resto se retira; los colores de
/// estado solo para estados.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Theme {
    pub bg: Color,
    pub fg: Color,
    /// Lo secundario (pistas, metadatos).
    pub muted: Color,
    /// Lo que casi no se ve (separadores, lo que ya pasó).
    pub faint: Color,
    /// El fondo de lo que sobresale: compositor, diálogos.
    pub surface: Color,
    /// La fila elegida de una lista.
    pub selected: Color,
    /// La marca y lo vivo (el azul del orbe en el tema de May-O).
    pub accent: Color,
    pub alarm: Color,
    pub warning: Color,
    pub success: Color,
}

const fn rgb(hex: u32) -> Color {
    Color::Rgb((hex >> 16) as u8, (hex >> 8) as u8, hex as u8)
}

pub const MAYO: Theme = Theme {
    bg: rgb(0x00_00_00),
    fg: rgb(0xf5_f5_f5),
    muted: rgb(0xa3_a3_a3),
    faint: rgb(0x5c_5c_5c),
    surface: rgb(0x0b_0d_14),
    selected: rgb(0x18_21_3d),
    accent: rgb(0x5b_7f_f5),
    alarm: rgb(0xff_8a_80),
    warning: rgb(0xf3_c0_57),
    success: rgb(0x6f_d3_9a),
};

pub const LIGHT: Theme = Theme {
    bg: rgb(0xff_ff_ff),
    fg: rgb(0x0a_0a_0a),
    muted: rgb(0x5c_5c_5c),
    faint: rgb(0xa3_a3_a3),
    surface: rgb(0xf6_f6_f6),
    selected: rgb(0xe2_e2_e2),
    accent: rgb(0x2f_54_d6),
    alarm: rgb(0xc4_2b_1c),
    warning: rgb(0x9a_5b_00),
    success: rgb(0x17_80_3d),
};

pub const THEMES: &[(&str, Theme)] = &[("mayo", MAYO), ("claro", LIGHT)];

pub fn find(name: &str) -> Option<Theme> {
    THEMES.iter().find(|(id, _)| *id == name).map(|(_, theme)| *theme)
}

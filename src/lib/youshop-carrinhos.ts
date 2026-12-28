import type { YouShopOffer } from "@/lib/youshop";

/**
 * Combinações de carrinho com link pronto na YouShop (criadas em 23 e 24/12/2026, preço igual ao do site,
 * frete SP e MG grátis, checkout Vonix, 3x). Chave: "slug|variante*qtd" em ordem, unidos por "+" (chaveCarrinho).
 * Carrinho fora desta lista paga na Appmax.
 */
export const YOUSHOP_CARRINHOS: Readonly<Record<string, YouShopOffer>> = {
  // Botox Vonix + Botox Vonix Matizador
  "botox-vonix-matizador|1Kg*1+botox-vonix|1Kg*1": { code: "HBEXFC3HYM7X4A2F", priceCents: 38580 },
  // Botox Vonix Matizador + Defrizante 300 ml
  "botox-vonix-matizador|1Kg*1+defrizante|300ml*1": { code: "OEQJDGGSOW7O0UAS", priceCents: 25680 },
  // Botox Vonix Matizador + Shampoo Anti-Resíduo Fio de Luz + Defrizante 300 ml
  "botox-vonix-matizador|1Kg*1+defrizante|300ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "VTBLJZAZOH2KAWD6", priceCents: 33570 },
  // Botox Vonix Matizador + Perfume Azul
  "botox-vonix-matizador|1Kg*1+perfume-capilar-vonix-azul|60ml*1": { code: "3KVYDQ57CLU3CLU1", priceCents: 24580 },
  // Botox Vonix Matizador + Perfume Ouro
  "botox-vonix-matizador|1Kg*1+perfume-capilar-vonix-ouro|60ml*1": { code: "RSXWQBYQZJYYQC1I", priceCents: 24580 },
  // Botox Vonix Matizador + Perfume Rubi
  "botox-vonix-matizador|1Kg*1+perfume-capilar-vonix-rubi|60ml*1": { code: "MRGVSM21D4ZFBECA", priceCents: 24580 },
  // Botox Vonix Matizador + Shampoo Anti-Resíduo Fio de Luz + Perfume Rubi
  "botox-vonix-matizador|1Kg*1+perfume-capilar-vonix-rubi|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "7NOUPVYPN3URQ6NM", priceCents: 32470 },
  // Botox Vonix Matizador + Perfume Verde
  "botox-vonix-matizador|1Kg*1+perfume-capilar-vonix-verde|60ml*1": { code: "UQ0HXDJ9QGBWWKSZ", priceCents: 24580 },
  // Botox Vonix Matizador + Progressiva Diamond
  "botox-vonix-matizador|1Kg*1+progressiva-diamond|1L*1": { code: "VQDMVPLLRZAP9950", priceCents: 36080 },
  // Progressiva Fio de Luz + Botox Vonix Matizador
  "botox-vonix-matizador|1Kg*1+progressiva-fio-de-luz|1L*1": { code: "S0VO1UL6EUBGFQM5", priceCents: 38580 },
  // Botox Vonix Matizador + Progressiva Lift em Gel
  "botox-vonix-matizador|1Kg*1+progressiva-lift-em-gel|1L*1": { code: "CHRR3EHASLKHTKYF", priceCents: 36180 },
  // Botox Vonix Matizador + Progressiva Special Matizadora
  "botox-vonix-matizador|1Kg*1+progressiva-vonix-special-matizadora|1L*1": { code: "AZKHEV8GFMXGOHIQ", priceCents: 37480 },
  // Botox Vonix Matizador + Reparador de Pontas
  "botox-vonix-matizador|1Kg*1+reparador-de-pontas|60ml*1": { code: "DVJHLRKNDHB2UBKI", priceCents: 26680 },
  // Botox Vonix Matizador + Shampoo Anti-Resíduo Fio de Luz + Reparador de Pontas
  "botox-vonix-matizador|1Kg*1+reparador-de-pontas|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "H5GOAMDYJVOQONXT", priceCents: 34570 },
  // Botox Vonix Matizador + Selagem Térmica Diamond
  "botox-vonix-matizador|1Kg*1+selagem-termica-diamond|1 L*1": { code: "D0E2DKGYKENUAEZ8", priceCents: 34180 },
  // Botox Vonix Matizador + Sérum Argan
  "botox-vonix-matizador|1Kg*1+serum-argan|60ml*1": { code: "FU9VONYECWUHARZG", priceCents: 28380 },
  // Botox Vonix Matizador + Shampoo Anti-Resíduo Fio de Luz + Sérum Argan
  "botox-vonix-matizador|1Kg*1+serum-argan|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "40J5K0KNILX5DQRE", priceCents: 36270 },
  // Botox Vonix Matizador + Shampoo Anti-Resíduo Fio de Luz
  "botox-vonix-matizador|1Kg*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "90JT9LRU5MICG7VN", priceCents: 26680 },
  // Botox Vonix Matizador + SOS Reconstrutor
  "botox-vonix-matizador|1Kg*1+sos-reconstrutor-capilar|1000ml*1": { code: "UVSX8ANGVNKLX5E2", priceCents: 36780 },
  // 2x Botox Vonix Matizador
  "botox-vonix-matizador|1Kg*2": { code: "HT92XXVDUPZ4CUFQ", priceCents: 37580 },
  // Botox Vonix
  "botox-vonix|1Kg*1": { code: "EGUTJ0XXVHWP5APX", priceCents: 19790 },
  // Botox Vonix + Defrizante 300 ml
  "botox-vonix|1Kg*1+defrizante|300ml*1": { code: "NQJ8LFOA6WQ0FFU1", priceCents: 26680 },
  // Botox Vonix + Shampoo Anti-Resíduo Fio de Luz + Defrizante 300 ml
  "botox-vonix|1Kg*1+defrizante|300ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "XJZ8ST1RLYDYXICR", priceCents: 34570 },
  // Botox Vonix + Perfume Azul
  "botox-vonix|1Kg*1+perfume-capilar-vonix-azul|60ml*1": { code: "HFYIDRAHN4GPLCLA", priceCents: 25580 },
  // Botox Vonix + Perfume Ouro
  "botox-vonix|1Kg*1+perfume-capilar-vonix-ouro|60ml*1": { code: "TWC6FMDD49AM4COX", priceCents: 25580 },
  // Botox Vonix + Perfume Rubi
  "botox-vonix|1Kg*1+perfume-capilar-vonix-rubi|60ml*1": { code: "BYGNYFAAY5ZCSON3", priceCents: 25580 },
  // Botox Vonix + Shampoo Anti-Resíduo Fio de Luz + Perfume Rubi
  "botox-vonix|1Kg*1+perfume-capilar-vonix-rubi|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "EY4MHRNP0UEYGLHZ", priceCents: 33470 },
  // Botox Vonix + Perfume Verde
  "botox-vonix|1Kg*1+perfume-capilar-vonix-verde|60ml*1": { code: "NFDTGCQSFMYUFWJ7", priceCents: 25580 },
  // Botox Vonix + Progressiva Diamond
  "botox-vonix|1Kg*1+progressiva-diamond|1L*1": { code: "K8EFNF2JSFSNC5CP", priceCents: 37080 },
  // Progressiva Fio de Luz + Botox Vonix
  "botox-vonix|1Kg*1+progressiva-fio-de-luz|1L*1": { code: "O8QM6D53KTZQL4MO", priceCents: 39580 },
  // Botox Vonix + Progressiva Lift em Gel
  "botox-vonix|1Kg*1+progressiva-lift-em-gel|1L*1": { code: "SKHL7XTQSO6NFJYC", priceCents: 37180 },
  // Botox Vonix + Progressiva Special Matizadora
  "botox-vonix|1Kg*1+progressiva-vonix-special-matizadora|1L*1": { code: "SEQDRCOPVZUJZNNP", priceCents: 38480 },
  // Botox Vonix + Reparador de Pontas
  "botox-vonix|1Kg*1+reparador-de-pontas|60ml*1": { code: "SQG6TXGAMNQKDL77", priceCents: 27680 },
  // Botox Vonix + Shampoo Anti-Resíduo Fio de Luz + Reparador de Pontas
  "botox-vonix|1Kg*1+reparador-de-pontas|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "A14JRUHRBOYH67GM", priceCents: 35570 },
  // Botox Vonix + Selagem Térmica Diamond
  "botox-vonix|1Kg*1+selagem-termica-diamond|1 L*1": { code: "FX6GH4UOJE5LAST1", priceCents: 35180 },
  // Botox Vonix + Sérum Argan
  "botox-vonix|1Kg*1+serum-argan|60ml*1": { code: "TVN74A7Z2L86QXR5", priceCents: 29380 },
  // Botox Vonix + Shampoo Anti-Resíduo Fio de Luz + Sérum Argan
  "botox-vonix|1Kg*1+serum-argan|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "X5GUQ2LPIK9LXI2K", priceCents: 37270 },
  // Botox Vonix + Shampoo Anti-Resíduo Fio de Luz
  "botox-vonix|1Kg*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "0WBVBFEWGNUISM0N", priceCents: 27680 },
  // Botox Vonix + SOS Reconstrutor
  "botox-vonix|1Kg*1+sos-reconstrutor-capilar|1000ml*1": { code: "1SN2WLL2WLEMKHE6", priceCents: 37780 },
  // 2x Botox Vonix
  "botox-vonix|1Kg*2": { code: "YZH5HD9EYEPQTGUG", priceCents: 39580 },
  // Kit Coco Nutri + Defrizante 300 ml
  "defrizante|300ml*1+kit-coco-nutri|Kit*1": { code: "JRJMDFXNTMB3TZSE", priceCents: 17780 },
  // Kit Desmaia + Defrizante 300 ml
  "defrizante|300ml*1+kit-desmaia|300ml*1": { code: "FLOW1AMRG8WJS7FE", priceCents: 17780 },
  // Kit Ultra Blond + Defrizante 300 ml
  "defrizante|300ml*1+kit-matizador-shampoo-e-mascara|Kit*1": { code: "OSBUTKJ5EGHLHVRF", priceCents: 14780 },
  // Máscara Teia Anabolizante + Defrizante 300 ml
  "defrizante|300ml*1+mascara-efeito-teia-anabolizante|1Kg*1": { code: "FPBEZN4YBRBQYAPW", priceCents: 18280 },
  // Máscara Teia Côco Nutri + Defrizante 300 ml
  "defrizante|300ml*1+mascara-efeito-teia-coco-nutri|1Kg*1": { code: "3PKI8MWOZSR8AHT8", priceCents: 18280 },
  // Máscara Teia Desmaia + Defrizante 300 ml
  "defrizante|300ml*1+mascara-efeito-teia-desmaia-cabelo|1Kg*1": { code: "VXCCNO3UFP7AAJC4", priceCents: 18280 },
  // Máscara Teia Tomba + Defrizante 300 ml
  "defrizante|300ml*1+mascara-efeito-teia-tomba-cabelo|1Kg*1": { code: "9QKWHIHRS07XVRM5", priceCents: 18280 },
  // Máscara Lanolina e Karité + Defrizante 300 ml
  "defrizante|300ml*1+mascara-hidratacao-lanolina-karite|960g*1": { code: "FUH5KTMVBQWOZE3P", priceCents: 18280 },
  // Máscara Argan + Defrizante 300 ml
  "defrizante|300ml*1+mascara-hidratante-argan-cartamo-coco|1Kg*1": { code: "TGS65RVTMRGPSKWT", priceCents: 18280 },
  // Máscara Nutri Repair + Defrizante 300 ml
  "defrizante|300ml*1+mascara-reparacao-nutri-repair|1Kg*1": { code: "W8JOJCCPQAF2K6VP", priceCents: 18280 },
  // Perfume Azul + Defrizante 300 ml
  "defrizante|300ml*1+perfume-capilar-vonix-azul|60ml*1": { code: "5KKRCMVE77LJYMRV", priceCents: 12680 },
  // Perfume Ouro + Defrizante 300 ml
  "defrizante|300ml*1+perfume-capilar-vonix-ouro|60ml*1": { code: "V2P5E8UJN0GQC6RW", priceCents: 12680 },
  // Perfume Rubi + Defrizante 300 ml
  "defrizante|300ml*1+perfume-capilar-vonix-rubi|60ml*1": { code: "YZTVM8CCDNL5I5A4", priceCents: 12680 },
  // Perfume Verde + Defrizante 300 ml
  "defrizante|300ml*1+perfume-capilar-vonix-verde|60ml*1": { code: "8ZEWFATKDUX2QAUU", priceCents: 12680 },
  // Progressiva Diamond + Defrizante 300 ml
  "defrizante|300ml*1+progressiva-diamond|1L*1": { code: "6INW84M5GQY3RED8", priceCents: 24180 },
  // Progressiva Diamond + Shampoo Anti-Resíduo Diamond + Defrizante 300 ml
  "defrizante|300ml*1+progressiva-diamond|1L*1+shampoo-diamond-anti-residuo|1L*1": { code: "SEZSSGZMPZRPK7K7", priceCents: 32070 },
  // Progressiva Fio de Luz + Defrizante 300 ml
  "defrizante|300ml*1+progressiva-fio-de-luz|1L*1": { code: "BQPCOPCLI4RC149B", priceCents: 26680 },
  // Progressiva Fio de Luz + Shampoo Anti-Resíduo Fio de Luz + Defrizante 300 ml
  "defrizante|300ml*1+progressiva-fio-de-luz|1L*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "IBX6QBXSDYYTDH4E", priceCents: 34570 },
  // Progressiva Lift em Gel + Defrizante 300 ml
  "defrizante|300ml*1+progressiva-lift-em-gel|1L*1": { code: "BKG57KX9VJAYBNNZ", priceCents: 24280 },
  // Progressiva Lift em Gel + Shampoo Anti-Resíduo Fio de Luz + Defrizante 300 ml
  "defrizante|300ml*1+progressiva-lift-em-gel|1L*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "ZI7TMNJMPIE2MISM", priceCents: 32170 },
  // Progressiva Special Matizadora + Defrizante 300 ml
  "defrizante|300ml*1+progressiva-vonix-special-matizadora|1L*1": { code: "PAKGOIATR39WL3HJ", priceCents: 25580 },
  // Progressiva Special Matizadora + Shampoo Anti-Resíduo Fio de Luz + Defrizante 300 ml
  "defrizante|300ml*1+progressiva-vonix-special-matizadora|1L*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "IKSIIUFDT9O6S8F0", priceCents: 33470 },
  // Defrizante 300 ml + Reparador de Pontas
  "defrizante|300ml*1+reparador-de-pontas|60ml*1": { code: "N6WMQERKU70ESOR2", priceCents: 14780 },
  // Defrizante 300 ml + Reparador de Pontas + Sérum Argan
  "defrizante|300ml*1+reparador-de-pontas|60ml*1+serum-argan|60ml*1": { code: "DUAR3BKNMRLUBC8B", priceCents: 24370 },
  // Selagem Térmica Diamond + Defrizante 300 ml
  "defrizante|300ml*1+selagem-termica-diamond|1 L*1": { code: "XVHENTKFPOADIXT1", priceCents: 22280 },
  // Selagem Térmica Diamond + Shampoo Anti-Resíduo Diamond + Defrizante 300 ml
  "defrizante|300ml*1+selagem-termica-diamond|1 L*1+shampoo-diamond-anti-residuo|1L*1": { code: "JEWN7JO4DTQKP6KE", priceCents: 30170 },
  // Defrizante 300 ml + Sérum Argan
  "defrizante|300ml*1+serum-argan|60ml*1": { code: "FWNR2FF4S59CQUDS", priceCents: 16480 },
  // Shampoo Anti-Resíduo Diamond + Defrizante 300 ml
  "defrizante|300ml*1+shampoo-diamond-anti-residuo|1L*1": { code: "VDAMHBQXNQSYGJ8Z", priceCents: 14780 },
  // Shampoo Anti-Resíduo Fio de Luz + Defrizante 300 ml
  "defrizante|300ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "UV2QEI1BAVHVX36C", priceCents: 14780 },
  // SOS Reconstrutor + Shampoo Anti-Resíduo Fio de Luz + Defrizante 300 ml
  "defrizante|300ml*1+shampoo-fio-de-luz-anti-residuo|1L*1+sos-reconstrutor-capilar|1000ml*1": { code: "DZEHO1AAVPPUZYJL", priceCents: 32770 },
  // Shampoo Anabolizante + Defrizante 300 ml
  "defrizante|300ml*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "O6DCPEP628TKFQDR", priceCents: 14780 },
  // Shampoo Desmaia Cabelo + Defrizante 300 ml
  "defrizante|300ml*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "RDVTZ0DZY96THV3B", priceCents: 14780 },
  // SOS Reconstrutor + Defrizante 300 ml
  "defrizante|300ml*1+sos-reconstrutor-capilar|1000ml*1": { code: "ZL6TILKHDZHC2UVF", priceCents: 24880 },
  // 2x Defrizante 300 ml
  "defrizante|300ml*2": { code: "Z3FV8TKDY7AC1KGN", priceCents: 13780 },
  // Kit Coco Nutri
  "kit-coco-nutri|Kit*1": { code: "YIWOJWDHARPN8YPR", priceCents: 10890 },
  // Kit Coco Nutri + Kit Desmaia
  "kit-coco-nutri|Kit*1+kit-desmaia|300ml*1": { code: "SLKY3OOUZRZ664AC", priceCents: 21780 },
  // Kit Coco Nutri + Kit Ultra Blond
  "kit-coco-nutri|Kit*1+kit-matizador-shampoo-e-mascara|Kit*1": { code: "G1EAY8LJ5OO887TM", priceCents: 18780 },
  // Kit Coco Nutri + Perfume Azul
  "kit-coco-nutri|Kit*1+perfume-capilar-vonix-azul|60ml*1": { code: "RZIZI1HJKDMEPO8P", priceCents: 16680 },
  // Kit Coco Nutri + Perfume Ouro
  "kit-coco-nutri|Kit*1+perfume-capilar-vonix-ouro|60ml*1": { code: "PU4S0IC1EOPBXXHL", priceCents: 16680 },
  // Kit Coco Nutri + Perfume Rubi
  "kit-coco-nutri|Kit*1+perfume-capilar-vonix-rubi|60ml*1": { code: "E0L50Z9XC6FLZOOD", priceCents: 16680 },
  // Kit Coco Nutri + Perfume Verde
  "kit-coco-nutri|Kit*1+perfume-capilar-vonix-verde|60ml*1": { code: "ACFVBXRHQAGI7OPT", priceCents: 16680 },
  // Kit Coco Nutri + Reparador de Pontas
  "kit-coco-nutri|Kit*1+reparador-de-pontas|60ml*1": { code: "PTEOSCEDSL2Q4OWH", priceCents: 18780 },
  // Kit Coco Nutri + Sérum Argan
  "kit-coco-nutri|Kit*1+serum-argan|60ml*1": { code: "XJCHV88U0BYZQGSS", priceCents: 20480 },
  // 2x Kit Coco Nutri
  "kit-coco-nutri|Kit*2": { code: "5VP0DJGVEFMX9B5I", priceCents: 21780 },
  // Kit Desmaia
  "kit-desmaia|300ml*1": { code: "IE5PIIXKX9QUZ2AJ", priceCents: 10890 },
  // Kit Desmaia + Kit Ultra Blond
  "kit-desmaia|300ml*1+kit-matizador-shampoo-e-mascara|Kit*1": { code: "138IPJUIATQEDIIX", priceCents: 18780 },
  // Kit Desmaia + Perfume Azul
  "kit-desmaia|300ml*1+perfume-capilar-vonix-azul|60ml*1": { code: "3P5L3IX0FBIQVFRX", priceCents: 16680 },
  // Kit Desmaia + Perfume Ouro
  "kit-desmaia|300ml*1+perfume-capilar-vonix-ouro|60ml*1": { code: "WEFABCCJAGFHDNMZ", priceCents: 16680 },
  // Kit Desmaia + Perfume Rubi
  "kit-desmaia|300ml*1+perfume-capilar-vonix-rubi|60ml*1": { code: "P4TJG04EACGSMIN1", priceCents: 16680 },
  // Kit Desmaia + Perfume Verde
  "kit-desmaia|300ml*1+perfume-capilar-vonix-verde|60ml*1": { code: "VZPTBANKTOE3WL0G", priceCents: 16680 },
  // Kit Desmaia + Reparador de Pontas
  "kit-desmaia|300ml*1+reparador-de-pontas|60ml*1": { code: "OVMHMVUXHEFPPQ7P", priceCents: 18780 },
  // Kit Desmaia + Sérum Argan
  "kit-desmaia|300ml*1+serum-argan|60ml*1": { code: "MBM740HQZFNYQTOS", priceCents: 20480 },
  // 2x Kit Desmaia
  "kit-desmaia|300ml*2": { code: "ZNUI9TOAPHSL2WH8", priceCents: 21780 },
  // Kit Ultra Blond + Perfume Azul
  "kit-matizador-shampoo-e-mascara|Kit*1+perfume-capilar-vonix-azul|60ml*1": { code: "UBMFWGSWRE1MWYZD", priceCents: 13680 },
  // Kit Ultra Blond + Perfume Ouro
  "kit-matizador-shampoo-e-mascara|Kit*1+perfume-capilar-vonix-ouro|60ml*1": { code: "FK9DM0ZN9I6613JU", priceCents: 13680 },
  // Kit Ultra Blond + Perfume Rubi
  "kit-matizador-shampoo-e-mascara|Kit*1+perfume-capilar-vonix-rubi|60ml*1": { code: "C3OSTGCWG6CZCGDI", priceCents: 13680 },
  // Kit Ultra Blond + Perfume Verde
  "kit-matizador-shampoo-e-mascara|Kit*1+perfume-capilar-vonix-verde|60ml*1": { code: "CJWTEJRSYWE7UMDL", priceCents: 13680 },
  // Kit Ultra Blond + Reparador de Pontas
  "kit-matizador-shampoo-e-mascara|Kit*1+reparador-de-pontas|60ml*1": { code: "QBK4JJT9OH67NSMS", priceCents: 15780 },
  // Kit Ultra Blond + Sérum Argan
  "kit-matizador-shampoo-e-mascara|Kit*1+serum-argan|60ml*1": { code: "6PBSZHGGJLX3JCJW", priceCents: 17480 },
  // 2x Kit Ultra Blond
  "kit-matizador-shampoo-e-mascara|Kit*2": { code: "EDNXLPYM1SUSMU2W", priceCents: 15780 },
  // Máscara Teia Anabolizante + Máscara Teia Côco Nutri
  "mascara-efeito-teia-anabolizante|1Kg*1+mascara-efeito-teia-coco-nutri|1Kg*1": { code: "TDHZFUM03REJOYMZ", priceCents: 22780 },
  // Máscara Teia Desmaia + Máscara Teia Anabolizante
  "mascara-efeito-teia-anabolizante|1Kg*1+mascara-efeito-teia-desmaia-cabelo|1Kg*1": { code: "B9NHVASZIQDXOENM", priceCents: 22780 },
  // Máscara Teia Anabolizante + Máscara Teia Tomba
  "mascara-efeito-teia-anabolizante|1Kg*1+mascara-efeito-teia-tomba-cabelo|1Kg*1": { code: "N5L0TCT9NX9ZLAYF", priceCents: 22780 },
  // Máscara Teia Anabolizante + Máscara Lanolina e Karité
  "mascara-efeito-teia-anabolizante|1Kg*1+mascara-hidratacao-lanolina-karite|960g*1": { code: "DFEN7ZTESK2K0HCO", priceCents: 22780 },
  // Máscara Teia Anabolizante + Máscara Argan
  "mascara-efeito-teia-anabolizante|1Kg*1+mascara-hidratante-argan-cartamo-coco|1Kg*1": { code: "UNQH4GNGJVC4XO7V", priceCents: 22780 },
  // Máscara Teia Anabolizante + Máscara Nutri Repair
  "mascara-efeito-teia-anabolizante|1Kg*1+mascara-reparacao-nutri-repair|1Kg*1": { code: "BCSU6UYKTNXJPIFP", priceCents: 22780 },
  // Máscara Teia Anabolizante + Perfume Azul
  "mascara-efeito-teia-anabolizante|1Kg*1+perfume-capilar-vonix-azul|60ml*1": { code: "WXTAVMLXQNJYGSYP", priceCents: 17180 },
  // Máscara Teia Anabolizante + Perfume Ouro
  "mascara-efeito-teia-anabolizante|1Kg*1+perfume-capilar-vonix-ouro|60ml*1": { code: "9R1RGV1TBRREPN6W", priceCents: 17180 },
  // Máscara Teia Anabolizante + Perfume Rubi
  "mascara-efeito-teia-anabolizante|1Kg*1+perfume-capilar-vonix-rubi|60ml*1": { code: "ZUGE6TPHVC3JOPVY", priceCents: 17180 },
  // Máscara Teia Anabolizante + Perfume Verde
  "mascara-efeito-teia-anabolizante|1Kg*1+perfume-capilar-vonix-verde|60ml*1": { code: "3HPDXOPFG0ZGIGLM", priceCents: 17180 },
  // Máscara Teia Anabolizante + Reparador de Pontas
  "mascara-efeito-teia-anabolizante|1Kg*1+reparador-de-pontas|60ml*1": { code: "Z95HLCCLAUHE1UUP", priceCents: 19280 },
  // Máscara Teia Anabolizante + Sérum Argan
  "mascara-efeito-teia-anabolizante|1Kg*1+serum-argan|60ml*1": { code: "WBRLZOPAI47G1N2E", priceCents: 20980 },
  // Shampoo Anti-Resíduo Diamond + Máscara Teia Anabolizante
  "mascara-efeito-teia-anabolizante|1Kg*1+shampoo-diamond-anti-residuo|1L*1": { code: "1WOEDUIQVC6C0AIX", priceCents: 19280 },
  // Shampoo Anti-Resíduo Fio de Luz + Máscara Teia Anabolizante
  "mascara-efeito-teia-anabolizante|1Kg*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "4DZ5CSJ3QOIQ3NCO", priceCents: 19280 },
  // Shampoo Anabolizante + Máscara Teia Anabolizante
  "mascara-efeito-teia-anabolizante|1Kg*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "FW5UOUGQ14GHY8G3", priceCents: 19280 },
  // Shampoo Desmaia Cabelo + Máscara Teia Anabolizante
  "mascara-efeito-teia-anabolizante|1Kg*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "4QO8BELP4APFWZSU", priceCents: 19280 },
  // 2x Máscara Teia Anabolizante
  "mascara-efeito-teia-anabolizante|1Kg*2": { code: "WEWM5KVQ7SB2MBCG", priceCents: 22780 },
  // Máscara Teia Desmaia + Máscara Teia Côco Nutri
  "mascara-efeito-teia-coco-nutri|1Kg*1+mascara-efeito-teia-desmaia-cabelo|1Kg*1": { code: "MF33S7AQQTTBB6F8", priceCents: 22780 },
  // Máscara Teia Côco Nutri + Máscara Teia Tomba
  "mascara-efeito-teia-coco-nutri|1Kg*1+mascara-efeito-teia-tomba-cabelo|1Kg*1": { code: "FSPTSULWRLQNBYIV", priceCents: 22780 },
  // Máscara Teia Côco Nutri + Máscara Lanolina e Karité
  "mascara-efeito-teia-coco-nutri|1Kg*1+mascara-hidratacao-lanolina-karite|960g*1": { code: "KCTXUH5WWUENCKIW", priceCents: 22780 },
  // Máscara Teia Côco Nutri + Máscara Argan
  "mascara-efeito-teia-coco-nutri|1Kg*1+mascara-hidratante-argan-cartamo-coco|1Kg*1": { code: "HLJHVXZ0YXMGW3MJ", priceCents: 22780 },
  // Máscara Teia Côco Nutri + Máscara Nutri Repair
  "mascara-efeito-teia-coco-nutri|1Kg*1+mascara-reparacao-nutri-repair|1Kg*1": { code: "01DQKD5VJ2AJBCZ6", priceCents: 22780 },
  // Máscara Teia Côco Nutri + Perfume Azul
  "mascara-efeito-teia-coco-nutri|1Kg*1+perfume-capilar-vonix-azul|60ml*1": { code: "QEDXJUHG282SJ3BD", priceCents: 17180 },
  // Máscara Teia Côco Nutri + Perfume Ouro
  "mascara-efeito-teia-coco-nutri|1Kg*1+perfume-capilar-vonix-ouro|60ml*1": { code: "DL8EUESLS6UWZCPF", priceCents: 17180 },
  // Máscara Teia Côco Nutri + Perfume Rubi
  "mascara-efeito-teia-coco-nutri|1Kg*1+perfume-capilar-vonix-rubi|60ml*1": { code: "DACTRSOMOJAI2ZQ6", priceCents: 17180 },
  // Máscara Teia Côco Nutri + Perfume Verde
  "mascara-efeito-teia-coco-nutri|1Kg*1+perfume-capilar-vonix-verde|60ml*1": { code: "T4TTX3WJMTJYEIMZ", priceCents: 17180 },
  // Máscara Teia Côco Nutri + Reparador de Pontas
  "mascara-efeito-teia-coco-nutri|1Kg*1+reparador-de-pontas|60ml*1": { code: "FJCIQ29TSMQPC5X6", priceCents: 19280 },
  // Máscara Teia Côco Nutri + Sérum Argan
  "mascara-efeito-teia-coco-nutri|1Kg*1+serum-argan|60ml*1": { code: "R0WSZYFPCCJL4QQ7", priceCents: 20980 },
  // Shampoo Anti-Resíduo Diamond + Máscara Teia Côco Nutri
  "mascara-efeito-teia-coco-nutri|1Kg*1+shampoo-diamond-anti-residuo|1L*1": { code: "VV6TAIFTZR6EDBZX", priceCents: 19280 },
  // Shampoo Anti-Resíduo Fio de Luz + Máscara Teia Côco Nutri
  "mascara-efeito-teia-coco-nutri|1Kg*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "LBJ8MEKGQMRNMMTP", priceCents: 19280 },
  // Shampoo Anabolizante + Máscara Teia Côco Nutri
  "mascara-efeito-teia-coco-nutri|1Kg*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "MS10OLRLJLQC2KZA", priceCents: 19280 },
  // Shampoo Desmaia Cabelo + Máscara Teia Côco Nutri
  "mascara-efeito-teia-coco-nutri|1Kg*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "5AYHWUFPSVCU3EGB", priceCents: 19280 },
  // 2x Máscara Teia Côco Nutri
  "mascara-efeito-teia-coco-nutri|1Kg*2": { code: "JVIHNDUDQH2TMMD4", priceCents: 22780 },
  // Máscara Teia Desmaia + Máscara Teia Tomba
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+mascara-efeito-teia-tomba-cabelo|1Kg*1": { code: "ANHZ2SJ3HZPQ0F8J", priceCents: 22780 },
  // Máscara Teia Desmaia + Máscara Lanolina e Karité
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+mascara-hidratacao-lanolina-karite|960g*1": { code: "UWLCWSWTGQPA3AD9", priceCents: 22780 },
  // Máscara Teia Desmaia + Máscara Argan
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+mascara-hidratante-argan-cartamo-coco|1Kg*1": { code: "LJJMCPZRXL56QDWD", priceCents: 22780 },
  // Máscara Teia Desmaia + Máscara Nutri Repair
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+mascara-reparacao-nutri-repair|1Kg*1": { code: "LCAZKJ94AWKJJOH6", priceCents: 22780 },
  // Máscara Teia Desmaia + Perfume Azul
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+perfume-capilar-vonix-azul|60ml*1": { code: "JJZNXCTEAIXHFSJY", priceCents: 17180 },
  // Máscara Teia Desmaia + Perfume Ouro
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+perfume-capilar-vonix-ouro|60ml*1": { code: "IMKXMLSKGULT9GUK", priceCents: 17180 },
  // Máscara Teia Desmaia + Perfume Rubi
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+perfume-capilar-vonix-rubi|60ml*1": { code: "0GZXJAQDYP2QMRQC", priceCents: 17180 },
  // Máscara Teia Desmaia + Perfume Verde
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+perfume-capilar-vonix-verde|60ml*1": { code: "R5SKCIZYPZXHE2Z9", priceCents: 17180 },
  // Máscara Teia Desmaia + Reparador de Pontas
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+reparador-de-pontas|60ml*1": { code: "ACTEYQQGBTHSD3D6", priceCents: 19280 },
  // Máscara Teia Desmaia + Sérum Argan
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+serum-argan|60ml*1": { code: "NNBHDZX6I0WA8IFT", priceCents: 20980 },
  // Shampoo Anti-Resíduo Diamond + Máscara Teia Desmaia
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+shampoo-diamond-anti-residuo|1L*1": { code: "TH9GQK8EABFEBQPX", priceCents: 19280 },
  // Shampoo Anti-Resíduo Fio de Luz + Máscara Teia Desmaia
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "IPEYZ3OJA1B4SNN4", priceCents: 19280 },
  // Shampoo Anabolizante + Máscara Teia Desmaia
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "EWFNXFP4ANAFTYLJ", priceCents: 19280 },
  // Shampoo Desmaia Cabelo + Máscara Teia Desmaia
  "mascara-efeito-teia-desmaia-cabelo|1Kg*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "WW3X7HPS0A8QAQ4Y", priceCents: 19280 },
  // 2x Máscara Teia Desmaia
  "mascara-efeito-teia-desmaia-cabelo|1Kg*2": { code: "HSLLP3H7CO3CF8PH", priceCents: 22780 },
  // Máscara Teia Tomba + Máscara Lanolina e Karité
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+mascara-hidratacao-lanolina-karite|960g*1": { code: "2B5LJ7YHTXGYDCOS", priceCents: 22780 },
  // Máscara Teia Tomba + Máscara Argan
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+mascara-hidratante-argan-cartamo-coco|1Kg*1": { code: "AKKPK1VIZE435FZU", priceCents: 22780 },
  // Máscara Teia Tomba + Máscara Nutri Repair
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+mascara-reparacao-nutri-repair|1Kg*1": { code: "SXEIXQPZJBAEYONG", priceCents: 22780 },
  // Máscara Teia Tomba + Perfume Azul
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+perfume-capilar-vonix-azul|60ml*1": { code: "BIRXDYGZZF2RHADT", priceCents: 17180 },
  // Máscara Teia Tomba + Perfume Ouro
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+perfume-capilar-vonix-ouro|60ml*1": { code: "IKBAVT8OJRVAG5QX", priceCents: 17180 },
  // Máscara Teia Tomba + Perfume Rubi
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+perfume-capilar-vonix-rubi|60ml*1": { code: "DEDG0F54O0Z3LKOD", priceCents: 17180 },
  // Máscara Teia Tomba + Perfume Verde
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+perfume-capilar-vonix-verde|60ml*1": { code: "ECOJPFEF2EQHE3FK", priceCents: 17180 },
  // Máscara Teia Tomba + Reparador de Pontas
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+reparador-de-pontas|60ml*1": { code: "ZKBCGGMUFQYXGNSB", priceCents: 19280 },
  // Máscara Teia Tomba + Sérum Argan
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+serum-argan|60ml*1": { code: "XXVPEUP4E0KZC6FT", priceCents: 20980 },
  // Shampoo Anti-Resíduo Diamond + Máscara Teia Tomba
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+shampoo-diamond-anti-residuo|1L*1": { code: "JYKJAKLOBOYNJPKK", priceCents: 19280 },
  // Shampoo Anti-Resíduo Fio de Luz + Máscara Teia Tomba
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "ZIYKQGKMF1YGWSQA", priceCents: 19280 },
  // Shampoo Anabolizante + Máscara Teia Tomba
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "VNLUPEVD4D8BJBTJ", priceCents: 19280 },
  // Shampoo Desmaia Cabelo + Máscara Teia Tomba
  "mascara-efeito-teia-tomba-cabelo|1Kg*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "3MN28MIQIIREVGWG", priceCents: 19280 },
  // 2x Máscara Teia Tomba
  "mascara-efeito-teia-tomba-cabelo|1Kg*2": { code: "FS5NBUP4DQTBOMCG", priceCents: 22780 },
  // Máscara Argan + Máscara Lanolina e Karité
  "mascara-hidratacao-lanolina-karite|960g*1+mascara-hidratante-argan-cartamo-coco|1Kg*1": { code: "CNCNSQQGPXXCF8RN", priceCents: 22780 },
  // Máscara Nutri Repair + Máscara Lanolina e Karité
  "mascara-hidratacao-lanolina-karite|960g*1+mascara-reparacao-nutri-repair|1Kg*1": { code: "YJSWK76NDVBKLTOS", priceCents: 22780 },
  // Máscara Lanolina e Karité + Perfume Azul
  "mascara-hidratacao-lanolina-karite|960g*1+perfume-capilar-vonix-azul|60ml*1": { code: "9UAS38UUYCLQ54VR", priceCents: 17180 },
  // Máscara Lanolina e Karité + Perfume Ouro
  "mascara-hidratacao-lanolina-karite|960g*1+perfume-capilar-vonix-ouro|60ml*1": { code: "FYM1MFZFAFPSDMHK", priceCents: 17180 },
  // Máscara Lanolina e Karité + Perfume Rubi
  "mascara-hidratacao-lanolina-karite|960g*1+perfume-capilar-vonix-rubi|60ml*1": { code: "JVCEUPLBWW8SQDTG", priceCents: 17180 },
  // Máscara Lanolina e Karité + Perfume Verde
  "mascara-hidratacao-lanolina-karite|960g*1+perfume-capilar-vonix-verde|60ml*1": { code: "GKXOHZB7H9VE7ER7", priceCents: 17180 },
  // Máscara Lanolina e Karité + Reparador de Pontas
  "mascara-hidratacao-lanolina-karite|960g*1+reparador-de-pontas|60ml*1": { code: "AE2YQWM3MPT5GRLQ", priceCents: 19280 },
  // Máscara Lanolina e Karité + Sérum Argan
  "mascara-hidratacao-lanolina-karite|960g*1+serum-argan|60ml*1": { code: "RBCGO7JOJWWJTOIK", priceCents: 20980 },
  // Shampoo Anti-Resíduo Diamond + Máscara Lanolina e Karité
  "mascara-hidratacao-lanolina-karite|960g*1+shampoo-diamond-anti-residuo|1L*1": { code: "ZVQ1F6X9S3XMBIGH", priceCents: 19280 },
  // Shampoo Anti-Resíduo Fio de Luz + Máscara Lanolina e Karité
  "mascara-hidratacao-lanolina-karite|960g*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "T4BWRJBNZ0K9XITC", priceCents: 19280 },
  // Shampoo Anabolizante + Máscara Lanolina e Karité
  "mascara-hidratacao-lanolina-karite|960g*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "IC8HUDTZCCQGZUHX", priceCents: 19280 },
  // Shampoo Desmaia Cabelo + Máscara Lanolina e Karité
  "mascara-hidratacao-lanolina-karite|960g*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "ZIZN3N8NUXBTTCBR", priceCents: 19280 },
  // 2x Máscara Lanolina e Karité
  "mascara-hidratacao-lanolina-karite|960g*2": { code: "ZBU7OVJR1FIFP191", priceCents: 22780 },
  // Máscara Argan + Máscara Nutri Repair
  "mascara-hidratante-argan-cartamo-coco|1Kg*1+mascara-reparacao-nutri-repair|1Kg*1": { code: "WNUGNW9JG6T6VTJU", priceCents: 22780 },
  // Máscara Argan + Perfume Azul
  "mascara-hidratante-argan-cartamo-coco|1Kg*1+perfume-capilar-vonix-azul|60ml*1": { code: "EHMHVMZJVE8365F3", priceCents: 17180 },
  // Máscara Argan + Perfume Ouro
  "mascara-hidratante-argan-cartamo-coco|1Kg*1+perfume-capilar-vonix-ouro|60ml*1": { code: "ZOOZ9PPPI79RMKP5", priceCents: 17180 },
  // Máscara Argan + Perfume Rubi
  "mascara-hidratante-argan-cartamo-coco|1Kg*1+perfume-capilar-vonix-rubi|60ml*1": { code: "XO53FOOEQIWJZPDF", priceCents: 17180 },
  // Máscara Argan + Perfume Verde
  "mascara-hidratante-argan-cartamo-coco|1Kg*1+perfume-capilar-vonix-verde|60ml*1": { code: "S1DXVETLQFG5DN3L", priceCents: 17180 },
  // Máscara Argan + Reparador de Pontas
  "mascara-hidratante-argan-cartamo-coco|1Kg*1+reparador-de-pontas|60ml*1": { code: "ZMQAVQFJGROR72JT", priceCents: 19280 },
  // Máscara Argan + Sérum Argan
  "mascara-hidratante-argan-cartamo-coco|1Kg*1+serum-argan|60ml*1": { code: "TTKLWAOMUSYVGGLH", priceCents: 20980 },
  // Shampoo Anti-Resíduo Diamond + Máscara Argan
  "mascara-hidratante-argan-cartamo-coco|1Kg*1+shampoo-diamond-anti-residuo|1L*1": { code: "WGDF8ALRPG99SONR", priceCents: 19280 },
  // Shampoo Anti-Resíduo Fio de Luz + Máscara Argan
  "mascara-hidratante-argan-cartamo-coco|1Kg*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "S5WHFUBRBMV6WNNB", priceCents: 19280 },
  // Shampoo Anabolizante + Máscara Argan
  "mascara-hidratante-argan-cartamo-coco|1Kg*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "LWNIAQXUHGOW3VPC", priceCents: 19280 },
  // Shampoo Desmaia Cabelo + Máscara Argan
  "mascara-hidratante-argan-cartamo-coco|1Kg*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "IRFCVYDUZZLQCJ3P", priceCents: 19280 },
  // 2x Máscara Argan
  "mascara-hidratante-argan-cartamo-coco|1Kg*2": { code: "NQGBOOAJAG3QNDNR", priceCents: 22780 },
  // Máscara Nutri Repair + Perfume Azul
  "mascara-reparacao-nutri-repair|1Kg*1+perfume-capilar-vonix-azul|60ml*1": { code: "YBPOQ6Q7SIFAOL6V", priceCents: 17180 },
  // Máscara Nutri Repair + Perfume Ouro
  "mascara-reparacao-nutri-repair|1Kg*1+perfume-capilar-vonix-ouro|60ml*1": { code: "9FWM2FEZ9YVI8NXB", priceCents: 17180 },
  // Máscara Nutri Repair + Perfume Rubi
  "mascara-reparacao-nutri-repair|1Kg*1+perfume-capilar-vonix-rubi|60ml*1": { code: "OMPOAAMIQTFJDWJN", priceCents: 17180 },
  // Máscara Nutri Repair + Perfume Verde
  "mascara-reparacao-nutri-repair|1Kg*1+perfume-capilar-vonix-verde|60ml*1": { code: "RXV0ZTZCKMWH9RNG", priceCents: 17180 },
  // Máscara Nutri Repair + Reparador de Pontas
  "mascara-reparacao-nutri-repair|1Kg*1+reparador-de-pontas|60ml*1": { code: "90VK0Z04LKUEM559", priceCents: 19280 },
  // Máscara Nutri Repair + Sérum Argan
  "mascara-reparacao-nutri-repair|1Kg*1+serum-argan|60ml*1": { code: "EXSZP7BEFJOTNV16", priceCents: 20980 },
  // Shampoo Anti-Resíduo Diamond + Máscara Nutri Repair
  "mascara-reparacao-nutri-repair|1Kg*1+shampoo-diamond-anti-residuo|1L*1": { code: "FXNXX0FBZU6XYALU", priceCents: 19280 },
  // Shampoo Anti-Resíduo Fio de Luz + Máscara Nutri Repair
  "mascara-reparacao-nutri-repair|1Kg*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "KMH5SONPUEZIK7FW", priceCents: 19280 },
  // Shampoo Anabolizante + Máscara Nutri Repair
  "mascara-reparacao-nutri-repair|1Kg*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "C2GZ6IOX9H7EARCU", priceCents: 19280 },
  // Shampoo Desmaia Cabelo + Máscara Nutri Repair
  "mascara-reparacao-nutri-repair|1Kg*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "3ZPPZSIXID8JLU8T", priceCents: 19280 },
  // 2x Máscara Nutri Repair
  "mascara-reparacao-nutri-repair|1Kg*2": { code: "C4J5Q8PD33TCTNFK", priceCents: 22780 },
  // Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1": { code: "WQ34BPB1UDSLDGWE", priceCents: 5790 },
  // Perfume Ouro + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+perfume-capilar-vonix-ouro|60ml*1": { code: "KSEHONOIAWBWZZDY", priceCents: 11580 },
  // Perfume Rubi + Perfume Ouro + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+perfume-capilar-vonix-ouro|60ml*1+perfume-capilar-vonix-rubi|60ml*1": { code: "XWKFSMTOLSWP04OK", priceCents: 17370 },
  // Perfume Rubi + Perfume Ouro + Perfume Azul + Perfume Verde
  "perfume-capilar-vonix-azul|60ml*1+perfume-capilar-vonix-ouro|60ml*1+perfume-capilar-vonix-rubi|60ml*1+perfume-capilar-vonix-verde|60ml*1": { code: "KGNKHSBRWMMZLLY6", priceCents: 23160 },
  // Perfume Ouro + Perfume Azul + Perfume Verde
  "perfume-capilar-vonix-azul|60ml*1+perfume-capilar-vonix-ouro|60ml*1+perfume-capilar-vonix-verde|60ml*1": { code: "QGYCRM355PN1COIE", priceCents: 17370 },
  // Perfume Rubi + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+perfume-capilar-vonix-rubi|60ml*1": { code: "8O7C0Y3W6MJI839O", priceCents: 11580 },
  // Perfume Rubi + Perfume Azul + Perfume Verde
  "perfume-capilar-vonix-azul|60ml*1+perfume-capilar-vonix-rubi|60ml*1+perfume-capilar-vonix-verde|60ml*1": { code: "GVH2XS6VL74LDQLW", priceCents: 17370 },
  // Perfume Azul + Perfume Verde
  "perfume-capilar-vonix-azul|60ml*1+perfume-capilar-vonix-verde|60ml*1": { code: "KLSXDDPJTRMCK3N0", priceCents: 11580 },
  // Progressiva Diamond + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+progressiva-diamond|1L*1": { code: "4WCHFVPQPRHJJ0Z7", priceCents: 23080 },
  // Progressiva Fio de Luz + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+progressiva-fio-de-luz|1L*1": { code: "RZLTOXOF6LTSKRGS", priceCents: 25580 },
  // Progressiva Lift em Gel + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+progressiva-lift-em-gel|1L*1": { code: "VVRVKOJZHUO8FN8S", priceCents: 23180 },
  // Progressiva Special Matizadora + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+progressiva-vonix-special-matizadora|1L*1": { code: "HT8CC1POUVMQ428F", priceCents: 24480 },
  // Perfume Azul + Reparador de Pontas
  "perfume-capilar-vonix-azul|60ml*1+reparador-de-pontas|60ml*1": { code: "MSNPJIDA7GL67HV0", priceCents: 13680 },
  // Selagem Térmica Diamond + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+selagem-termica-diamond|1 L*1": { code: "VYIKJZULI9TN49JS", priceCents: 21180 },
  // Perfume Azul + Sérum Argan
  "perfume-capilar-vonix-azul|60ml*1+serum-argan|60ml*1": { code: "C7PS2LVYVODVFVEB", priceCents: 15380 },
  // Shampoo Anti-Resíduo Diamond + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+shampoo-diamond-anti-residuo|1L*1": { code: "WU4SJWJFCUISTSLF", priceCents: 13680 },
  // Shampoo Anti-Resíduo Fio de Luz + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "TWR1KQJ6CMHPGN85", priceCents: 13680 },
  // Shampoo Anabolizante + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "WNPGPNWVPG1PDDO6", priceCents: 13680 },
  // Shampoo Desmaia Cabelo + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "UNDNTHYOJ6CWUCDK", priceCents: 13680 },
  // SOS Reconstrutor + Perfume Azul
  "perfume-capilar-vonix-azul|60ml*1+sos-reconstrutor-capilar|1000ml*1": { code: "KIWCYYZVYWFGNM8U", priceCents: 23780 },
  // 2x Perfume Azul
  "perfume-capilar-vonix-azul|60ml*2": { code: "XBSMKGCI936WB66B", priceCents: 11580 },
  // Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*1": { code: "FIKCCSPORG39NMCP", priceCents: 5790 },
  // Perfume Rubi + Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*1+perfume-capilar-vonix-rubi|60ml*1": { code: "ROX17ASXIDM4MWCR", priceCents: 11580 },
  // Perfume Rubi + Perfume Ouro + Perfume Verde
  "perfume-capilar-vonix-ouro|60ml*1+perfume-capilar-vonix-rubi|60ml*1+perfume-capilar-vonix-verde|60ml*1": { code: "JVWVZ1TQXIXNXIYF", priceCents: 17370 },
  // Perfume Ouro + Perfume Verde
  "perfume-capilar-vonix-ouro|60ml*1+perfume-capilar-vonix-verde|60ml*1": { code: "TTCKM8ZDB7ONE080", priceCents: 11580 },
  // Progressiva Diamond + Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*1+progressiva-diamond|1L*1": { code: "PKECVC2L8YYYMU7T", priceCents: 23080 },
  // Progressiva Fio de Luz + Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*1+progressiva-fio-de-luz|1L*1": { code: "HCQZEXQQXRLYEAEG", priceCents: 25580 },
  // Progressiva Lift em Gel + Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*1+progressiva-lift-em-gel|1L*1": { code: "PUJVKZK5U6DSCHNR", priceCents: 23180 },
  // Progressiva Special Matizadora + Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*1+progressiva-vonix-special-matizadora|1L*1": { code: "YAQUVFYLXDKYFXSN", priceCents: 24480 },
  // Perfume Ouro + Reparador de Pontas
  "perfume-capilar-vonix-ouro|60ml*1+reparador-de-pontas|60ml*1": { code: "DZADLJT5P9VJ1KDD", priceCents: 13680 },
  // Selagem Térmica Diamond + Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*1+selagem-termica-diamond|1 L*1": { code: "BHFZTL94ZMSWAIG1", priceCents: 21180 },
  // Perfume Ouro + Sérum Argan
  "perfume-capilar-vonix-ouro|60ml*1+serum-argan|60ml*1": { code: "YXCNTIYHE1EIUP4V", priceCents: 15380 },
  // Shampoo Anti-Resíduo Diamond + Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*1+shampoo-diamond-anti-residuo|1L*1": { code: "HO4720QRJMRWY2Z2", priceCents: 13680 },
  // Shampoo Anti-Resíduo Fio de Luz + Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "1U1OQXNZOUKKCXTL", priceCents: 13680 },
  // Shampoo Anabolizante + Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "RCQAOCUBMVFCRL8B", priceCents: 13680 },
  // Shampoo Desmaia Cabelo + Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "HDXKUYUIBXXSEOUF", priceCents: 13680 },
  // SOS Reconstrutor + Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*1+sos-reconstrutor-capilar|1000ml*1": { code: "MWVQYKWP6CZ34ITF", priceCents: 23780 },
  // 2x Perfume Ouro
  "perfume-capilar-vonix-ouro|60ml*2": { code: "GNAF4CEFHAHARNZJ", priceCents: 11580 },
  // Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1": { code: "XWHZDWR7B7UCXNJG", priceCents: 5790 },
  // Perfume Rubi + Perfume Verde
  "perfume-capilar-vonix-rubi|60ml*1+perfume-capilar-vonix-verde|60ml*1": { code: "SFKG8FXWYIYNTV9L", priceCents: 11580 },
  // Progressiva Diamond + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+progressiva-diamond|1L*1": { code: "H1YJRDUOC820WZD3", priceCents: 23080 },
  // Progressiva Diamond + Shampoo Anti-Resíduo Diamond + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+progressiva-diamond|1L*1+shampoo-diamond-anti-residuo|1L*1": { code: "IZ8BLPJNQKLAADOE", priceCents: 30970 },
  // Progressiva Fio de Luz + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+progressiva-fio-de-luz|1L*1": { code: "9ZF4DDZIT3RCZRPV", priceCents: 25580 },
  // Progressiva Fio de Luz + Shampoo Anti-Resíduo Fio de Luz + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+progressiva-fio-de-luz|1L*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "SWIV6BLFIT5ZMBWP", priceCents: 33470 },
  // Progressiva Lift em Gel + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+progressiva-lift-em-gel|1L*1": { code: "GINH9MQ2ZZVXZ83Y", priceCents: 23180 },
  // Progressiva Lift em Gel + Shampoo Anti-Resíduo Fio de Luz + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+progressiva-lift-em-gel|1L*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "GDCPEV61JQHFTQTB", priceCents: 31070 },
  // Progressiva Special Matizadora + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+progressiva-vonix-special-matizadora|1L*1": { code: "BHR6LHVGJQKK07DD", priceCents: 24480 },
  // Progressiva Special Matizadora + Shampoo Anti-Resíduo Fio de Luz + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+progressiva-vonix-special-matizadora|1L*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "BIGKUQ0ENI4MJZID", priceCents: 32370 },
  // Perfume Rubi + Reparador de Pontas
  "perfume-capilar-vonix-rubi|60ml*1+reparador-de-pontas|60ml*1": { code: "IARGXLFOAOE8AGBS", priceCents: 13680 },
  // Selagem Térmica Diamond + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+selagem-termica-diamond|1 L*1": { code: "GEKPKYVUZKAEFFXX", priceCents: 21180 },
  // Selagem Térmica Diamond + Shampoo Anti-Resíduo Diamond + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+selagem-termica-diamond|1 L*1+shampoo-diamond-anti-residuo|1L*1": { code: "7G2A7JY6YO5TPVVK", priceCents: 29070 },
  // Perfume Rubi + Sérum Argan
  "perfume-capilar-vonix-rubi|60ml*1+serum-argan|60ml*1": { code: "CERFJ4OQCPICPDH6", priceCents: 15380 },
  // Shampoo Anti-Resíduo Diamond + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+shampoo-diamond-anti-residuo|1L*1": { code: "9SWQTEKEEOD3U3WC", priceCents: 13680 },
  // Shampoo Anti-Resíduo Fio de Luz + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "BIFP4CVRQOK1LBHO", priceCents: 13680 },
  // SOS Reconstrutor + Shampoo Anti-Resíduo Fio de Luz + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1+sos-reconstrutor-capilar|1000ml*1": { code: "FS3CKQPBGMEVJLAQ", priceCents: 31670 },
  // Shampoo Anabolizante + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "KRNNNZT8OALQ3RNU", priceCents: 13680 },
  // Shampoo Desmaia Cabelo + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "84J3TOGSSD8KU2ZN", priceCents: 13680 },
  // SOS Reconstrutor + Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*1+sos-reconstrutor-capilar|1000ml*1": { code: "D1R0FTTREHLMHHDC", priceCents: 23780 },
  // 2x Perfume Rubi
  "perfume-capilar-vonix-rubi|60ml*2": { code: "2YGJUEKHCBBXCRGJ", priceCents: 11580 },
  // Perfume Verde
  "perfume-capilar-vonix-verde|60ml*1": { code: "ULGHIYT3N53BKFQ5", priceCents: 5790 },
  // Progressiva Diamond + Perfume Verde
  "perfume-capilar-vonix-verde|60ml*1+progressiva-diamond|1L*1": { code: "9YDENNMJR4OGAWCI", priceCents: 23080 },
  // Progressiva Fio de Luz + Perfume Verde
  "perfume-capilar-vonix-verde|60ml*1+progressiva-fio-de-luz|1L*1": { code: "1KIAMN6LNA95O4WX", priceCents: 25580 },
  // Progressiva Lift em Gel + Perfume Verde
  "perfume-capilar-vonix-verde|60ml*1+progressiva-lift-em-gel|1L*1": { code: "9OMJ0BWOI5XWSVR9", priceCents: 23180 },
  // Progressiva Special Matizadora + Perfume Verde
  "perfume-capilar-vonix-verde|60ml*1+progressiva-vonix-special-matizadora|1L*1": { code: "FCFZWJ7KOKHYD9MV", priceCents: 24480 },
  // Perfume Verde + Reparador de Pontas
  "perfume-capilar-vonix-verde|60ml*1+reparador-de-pontas|60ml*1": { code: "WGPFBYEHP2GSLIFO", priceCents: 13680 },
  // Selagem Térmica Diamond + Perfume Verde
  "perfume-capilar-vonix-verde|60ml*1+selagem-termica-diamond|1 L*1": { code: "WMZRMYO1EMI4OEOC", priceCents: 21180 },
  // Perfume Verde + Sérum Argan
  "perfume-capilar-vonix-verde|60ml*1+serum-argan|60ml*1": { code: "3BFP5D88P8BPUFUH", priceCents: 15380 },
  // Shampoo Anti-Resíduo Diamond + Perfume Verde
  "perfume-capilar-vonix-verde|60ml*1+shampoo-diamond-anti-residuo|1L*1": { code: "72QHTYRCWVX8X3ZQ", priceCents: 13680 },
  // Shampoo Anti-Resíduo Fio de Luz + Perfume Verde
  "perfume-capilar-vonix-verde|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "WLRX4ZWAPKK5DLRO", priceCents: 13680 },
  // Shampoo Anabolizante + Perfume Verde
  "perfume-capilar-vonix-verde|60ml*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "ENCEDCFRF66HW3QV", priceCents: 13680 },
  // Shampoo Desmaia Cabelo + Perfume Verde
  "perfume-capilar-vonix-verde|60ml*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "HLZYXSVLHTDFG1DK", priceCents: 13680 },
  // SOS Reconstrutor + Perfume Verde
  "perfume-capilar-vonix-verde|60ml*1+sos-reconstrutor-capilar|1000ml*1": { code: "5QN2DVN69XDA2DPZ", priceCents: 23780 },
  // 2x Perfume Verde
  "perfume-capilar-vonix-verde|60ml*2": { code: "3AP5ZZ8VKCWYZOVN", priceCents: 11580 },
  // Progressiva Fio de Luz + Progressiva Diamond
  "progressiva-diamond|1L*1+progressiva-fio-de-luz|1L*1": { code: "PSV2ZQ9T226PYKX3", priceCents: 37080 },
  // Progressiva Diamond + Progressiva Lift em Gel
  "progressiva-diamond|1L*1+progressiva-lift-em-gel|1L*1": { code: "KL5VODVGJPR9QXWG", priceCents: 34680 },
  // Progressiva Diamond + Progressiva Special Matizadora
  "progressiva-diamond|1L*1+progressiva-vonix-special-matizadora|1L*1": { code: "XH0A4Z4KSCHYSDI7", priceCents: 35980 },
  // Progressiva Diamond + Reparador de Pontas
  "progressiva-diamond|1L*1+reparador-de-pontas|60ml*1": { code: "I7BEI6FKJDM5PIEF", priceCents: 25180 },
  // Progressiva Diamond + Shampoo Anti-Resíduo Diamond + Reparador de Pontas
  "progressiva-diamond|1L*1+reparador-de-pontas|60ml*1+shampoo-diamond-anti-residuo|1L*1": { code: "L3AANXTJNWEPHXGB", priceCents: 33070 },
  // Progressiva Diamond + Selagem Térmica Diamond
  "progressiva-diamond|1L*1+selagem-termica-diamond|1 L*1": { code: "B9T2RWGCDTCKB63X", priceCents: 32680 },
  // Progressiva Diamond + Sérum Argan
  "progressiva-diamond|1L*1+serum-argan|60ml*1": { code: "UOQ02CBSUDBCAEXK", priceCents: 26880 },
  // Progressiva Diamond + Shampoo Anti-Resíduo Diamond + Sérum Argan
  "progressiva-diamond|1L*1+serum-argan|60ml*1+shampoo-diamond-anti-residuo|1L*1": { code: "EC60R8NV9VRX35QW", priceCents: 34770 },
  // Progressiva Diamond + Shampoo Anti-Resíduo Diamond
  "progressiva-diamond|1L*1+shampoo-diamond-anti-residuo|1L*1": { code: "DRIHRX5KOOXWOKHT", priceCents: 25180 },
  // Progressiva Diamond + SOS Reconstrutor
  "progressiva-diamond|1L*1+sos-reconstrutor-capilar|1000ml*1": { code: "WHYHILOKDOQLNUC7", priceCents: 35280 },
  // 2x Progressiva Diamond
  "progressiva-diamond|1L*2": { code: "H7Z7JDAGOWKRLJIS", priceCents: 34580 },
  // Progressiva Fio de Luz
  "progressiva-fio-de-luz|1L*1": { code: "OEG5OINYEDTDTKIF", priceCents: 19790 },
  // Progressiva Fio de Luz + Progressiva Lift em Gel
  "progressiva-fio-de-luz|1L*1+progressiva-lift-em-gel|1L*1": { code: "MEXL6WOV0ZKSQIHZ", priceCents: 37180 },
  // Progressiva Fio de Luz + Progressiva Special Matizadora
  "progressiva-fio-de-luz|1L*1+progressiva-vonix-special-matizadora|1L*1": { code: "NU7PWABDEZABUVUM", priceCents: 38480 },
  // Progressiva Fio de Luz + Reparador de Pontas
  "progressiva-fio-de-luz|1L*1+reparador-de-pontas|60ml*1": { code: "IIGPOTZHLLZ3JCEW", priceCents: 27680 },
  // Progressiva Fio de Luz + Shampoo Anti-Resíduo Fio de Luz + Reparador de Pontas
  "progressiva-fio-de-luz|1L*1+reparador-de-pontas|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "1H0B1LM3CJZBYWSI", priceCents: 35570 },
  // Progressiva Fio de Luz + Selagem Térmica Diamond
  "progressiva-fio-de-luz|1L*1+selagem-termica-diamond|1 L*1": { code: "G6IXKOVCUNXITNYG", priceCents: 35180 },
  // Progressiva Fio de Luz + Sérum Argan
  "progressiva-fio-de-luz|1L*1+serum-argan|60ml*1": { code: "LW6DAGVCXAVPNALJ", priceCents: 29380 },
  // Progressiva Fio de Luz + Shampoo Anti-Resíduo Fio de Luz + Sérum Argan
  "progressiva-fio-de-luz|1L*1+serum-argan|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "RIZ4QDWP9KXJRUZD", priceCents: 37270 },
  // Progressiva Fio de Luz + Shampoo Anti-Resíduo Fio de Luz
  "progressiva-fio-de-luz|1L*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "9MRNBBEALPL2PSWJ", priceCents: 27680 },
  // Progressiva Fio de Luz + SOS Reconstrutor
  "progressiva-fio-de-luz|1L*1+sos-reconstrutor-capilar|1000ml*1": { code: "KJNPWAEMG9XMW08M", priceCents: 37780 },
  // 2x Progressiva Fio de Luz
  "progressiva-fio-de-luz|1L*2": { code: "XBY7JPAVEG03SYKY", priceCents: 39580 },
  // Progressiva Lift em Gel + Progressiva Special Matizadora
  "progressiva-lift-em-gel|1L*1+progressiva-vonix-special-matizadora|1L*1": { code: "SK3YPKEHKIUW6OOH", priceCents: 36080 },
  // Progressiva Lift em Gel + Reparador de Pontas
  "progressiva-lift-em-gel|1L*1+reparador-de-pontas|60ml*1": { code: "XUN3X3ULNWUQJF8E", priceCents: 25280 },
  // Progressiva Lift em Gel + Shampoo Anti-Resíduo Fio de Luz + Reparador de Pontas
  "progressiva-lift-em-gel|1L*1+reparador-de-pontas|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "DJITZEJ8GR0FWYIU", priceCents: 33170 },
  // Progressiva Lift em Gel + Selagem Térmica Diamond
  "progressiva-lift-em-gel|1L*1+selagem-termica-diamond|1 L*1": { code: "BFXIQA7SXTB5TAZD", priceCents: 32780 },
  // Progressiva Lift em Gel + Sérum Argan
  "progressiva-lift-em-gel|1L*1+serum-argan|60ml*1": { code: "USS4ES1S2PVOPSVK", priceCents: 26980 },
  // Progressiva Lift em Gel + Shampoo Anti-Resíduo Fio de Luz + Sérum Argan
  "progressiva-lift-em-gel|1L*1+serum-argan|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "CD4TQRZ2CBUHMZHK", priceCents: 34870 },
  // Progressiva Lift em Gel + Shampoo Anti-Resíduo Fio de Luz
  "progressiva-lift-em-gel|1L*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "OXAHXSE1EXYBF3Y5", priceCents: 25280 },
  // Progressiva Lift em Gel + SOS Reconstrutor
  "progressiva-lift-em-gel|1L*1+sos-reconstrutor-capilar|1000ml*1": { code: "OZU0PJ4DULHU3I16", priceCents: 35380 },
  // 2x Progressiva Lift em Gel
  "progressiva-lift-em-gel|1L*2": { code: "1KMBYL4SVIH0T900", priceCents: 34780 },
  // Progressiva Special Matizadora + Reparador de Pontas
  "progressiva-vonix-special-matizadora|1L*1+reparador-de-pontas|60ml*1": { code: "2WVNQ5A6QVSGPMFW", priceCents: 26580 },
  // Progressiva Special Matizadora + Shampoo Anti-Resíduo Fio de Luz + Reparador de Pontas
  "progressiva-vonix-special-matizadora|1L*1+reparador-de-pontas|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "LQEDCEQ2N6HOVAP0", priceCents: 34470 },
  // Progressiva Special Matizadora + Selagem Térmica Diamond
  "progressiva-vonix-special-matizadora|1L*1+selagem-termica-diamond|1 L*1": { code: "J2R2EBHQ7SQFYVG1", priceCents: 34080 },
  // Progressiva Special Matizadora + Sérum Argan
  "progressiva-vonix-special-matizadora|1L*1+serum-argan|60ml*1": { code: "V8JFOGDDU7EUCQOB", priceCents: 28280 },
  // Progressiva Special Matizadora + Shampoo Anti-Resíduo Fio de Luz + Sérum Argan
  "progressiva-vonix-special-matizadora|1L*1+serum-argan|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "0HRZRJTSOSSXDU9Q", priceCents: 36170 },
  // Progressiva Special Matizadora + Shampoo Anti-Resíduo Fio de Luz
  "progressiva-vonix-special-matizadora|1L*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "CIU670H03YBUSNIQ", priceCents: 26580 },
  // Progressiva Special Matizadora + SOS Reconstrutor
  "progressiva-vonix-special-matizadora|1L*1+sos-reconstrutor-capilar|1000ml*1": { code: "QZO4FLCDFGFF9QAQ", priceCents: 36680 },
  // 2x Progressiva Special Matizadora
  "progressiva-vonix-special-matizadora|1L*2": { code: "I7DG7Q7D44ACIRWV", priceCents: 37380 },
  // Selagem Térmica Diamond + Reparador de Pontas
  "reparador-de-pontas|60ml*1+selagem-termica-diamond|1 L*1": { code: "XISHDLQQO7TECGYU", priceCents: 23280 },
  // Selagem Térmica Diamond + Shampoo Anti-Resíduo Diamond + Reparador de Pontas
  "reparador-de-pontas|60ml*1+selagem-termica-diamond|1 L*1+shampoo-diamond-anti-residuo|1L*1": { code: "VQUMPKK6FGTOUPMA", priceCents: 31170 },
  // Reparador de Pontas + Sérum Argan
  "reparador-de-pontas|60ml*1+serum-argan|60ml*1": { code: "CMQTYRKDYTL6G8Y0", priceCents: 17480 },
  // Shampoo Anti-Resíduo Diamond + Reparador de Pontas
  "reparador-de-pontas|60ml*1+shampoo-diamond-anti-residuo|1L*1": { code: "CUJCMJ6B8RSXJJT0", priceCents: 15780 },
  // Shampoo Anti-Resíduo Fio de Luz + Reparador de Pontas
  "reparador-de-pontas|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "ZD0MZKYMLIDA8EFM", priceCents: 15780 },
  // SOS Reconstrutor + Shampoo Anti-Resíduo Fio de Luz + Reparador de Pontas
  "reparador-de-pontas|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1+sos-reconstrutor-capilar|1000ml*1": { code: "RGXZWXNUOJIAJGIA", priceCents: 33770 },
  // Shampoo Anabolizante + Reparador de Pontas
  "reparador-de-pontas|60ml*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "DBCAM5AGOG0VJHJM", priceCents: 15780 },
  // Shampoo Desmaia Cabelo + Reparador de Pontas
  "reparador-de-pontas|60ml*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "SSMMYPIZYNRXL2TQ", priceCents: 15780 },
  // SOS Reconstrutor + Reparador de Pontas
  "reparador-de-pontas|60ml*1+sos-reconstrutor-capilar|1000ml*1": { code: "LGF77HV8OKDQY1NT", priceCents: 25880 },
  // 2x Reparador de Pontas
  "reparador-de-pontas|60ml*2": { code: "WXXRTO1DQYJIUVLX", priceCents: 15780 },
  // Selagem Térmica Diamond + Sérum Argan
  "selagem-termica-diamond|1 L*1+serum-argan|60ml*1": { code: "EBPRIJ38AJQ0HTC7", priceCents: 24980 },
  // Selagem Térmica Diamond + Shampoo Anti-Resíduo Diamond + Sérum Argan
  "selagem-termica-diamond|1 L*1+serum-argan|60ml*1+shampoo-diamond-anti-residuo|1L*1": { code: "9GENDI8ORYHTWOYM", priceCents: 32870 },
  // Selagem Térmica Diamond + Shampoo Anti-Resíduo Diamond
  "selagem-termica-diamond|1 L*1+shampoo-diamond-anti-residuo|1L*1": { code: "CEWQZIJMGVJMT7BL", priceCents: 23280 },
  // SOS Reconstrutor + Selagem Térmica Diamond
  "selagem-termica-diamond|1 L*1+sos-reconstrutor-capilar|1000ml*1": { code: "6ICG7PDA9WW57EUO", priceCents: 33380 },
  // 2x Selagem Térmica Diamond
  "selagem-termica-diamond|1 L*2": { code: "VY87PWJY5SVN5XUV", priceCents: 30780 },
  // Shampoo Anti-Resíduo Diamond + Sérum Argan
  "serum-argan|60ml*1+shampoo-diamond-anti-residuo|1L*1": { code: "UZOO89XVLVR9PTIN", priceCents: 17480 },
  // Shampoo Anti-Resíduo Fio de Luz + Sérum Argan
  "serum-argan|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "IULBDT2O60BPNBSZ", priceCents: 17480 },
  // SOS Reconstrutor + Shampoo Anti-Resíduo Fio de Luz + Sérum Argan
  "serum-argan|60ml*1+shampoo-fio-de-luz-anti-residuo|1L*1+sos-reconstrutor-capilar|1000ml*1": { code: "MSM4WVREJPKITP7T", priceCents: 35470 },
  // Shampoo Anabolizante + Sérum Argan
  "serum-argan|60ml*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "VI2NYMLTUZFLLDVH", priceCents: 17480 },
  // Shampoo Desmaia Cabelo + Sérum Argan
  "serum-argan|60ml*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "9Y6CMWYEIH0ZSPQR", priceCents: 17480 },
  // SOS Reconstrutor + Sérum Argan
  "serum-argan|60ml*1+sos-reconstrutor-capilar|1000ml*1": { code: "CVI1USRMA0CLQS0X", priceCents: 27580 },
  // 2x Sérum Argan
  "serum-argan|60ml*2": { code: "AIHWJW8RWWO9B5IJ", priceCents: 19180 },
  // Shampoo Anti-Resíduo Fio de Luz + Shampoo Anti-Resíduo Diamond
  "shampoo-diamond-anti-residuo|1L*1+shampoo-fio-de-luz-anti-residuo|1L*1": { code: "0L9JETXKYAIH2XEJ", priceCents: 15780 },
  // Shampoo Anti-Resíduo Diamond + Shampoo Anabolizante
  "shampoo-diamond-anti-residuo|1L*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "YU6E9J6L3SUFZFKB", priceCents: 15780 },
  // Shampoo Anti-Resíduo Diamond + Shampoo Desmaia Cabelo
  "shampoo-diamond-anti-residuo|1L*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "XHE14RFQO6G7TFSR", priceCents: 15780 },
  // 2x Shampoo Anti-Resíduo Diamond
  "shampoo-diamond-anti-residuo|1L*2": { code: "7B5UU08TSV7PVGW0", priceCents: 15780 },
  // Shampoo Anti-Resíduo Fio de Luz + Shampoo Anabolizante
  "shampoo-fio-de-luz-anti-residuo|1L*1+shampoo-hidratante-anabolizante-capilar|1L*1": { code: "8JTWIPEKT08XOAN9", priceCents: 15780 },
  // Shampoo Anti-Resíduo Fio de Luz + Shampoo Desmaia Cabelo
  "shampoo-fio-de-luz-anti-residuo|1L*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "A0XO6YTRN0VXW8DF", priceCents: 15780 },
  // SOS Reconstrutor + Shampoo Anti-Resíduo Fio de Luz
  "shampoo-fio-de-luz-anti-residuo|1L*1+sos-reconstrutor-capilar|1000ml*1": { code: "RBFG1MACKRRX84CI", priceCents: 25880 },
  // 2x Shampoo Anti-Resíduo Fio de Luz
  "shampoo-fio-de-luz-anti-residuo|1L*2": { code: "COMD5BO1MACFWZJY", priceCents: 15780 },
  // Shampoo Desmaia Cabelo + Shampoo Anabolizante
  "shampoo-hidratante-anabolizante-capilar|1L*1+shampoo-hidratante-desmaia-cabelo|1L*1": { code: "LITXW75V1OLOXQUZ", priceCents: 15780 },
  // 2x Shampoo Anabolizante
  "shampoo-hidratante-anabolizante-capilar|1L*2": { code: "NDFEHJZBKGSDWRUH", priceCents: 15780 },
  // 2x Shampoo Desmaia Cabelo
  "shampoo-hidratante-desmaia-cabelo|1L*2": { code: "8ZP5MMWYSOGUFZES", priceCents: 15780 },
  // 2x SOS Reconstrutor
  "sos-reconstrutor-capilar|1000ml*2": { code: "PVSGMTBCJIK92H0H", priceCents: 35980 },
};

(function (global) {
  'use strict';

  /**
   * DownByIt Media Hub — Universal Video Platform & Embed Registry
   * Maps domains & host patterns across Social, Short-Form, Streaming, Broadcast,
   * Live, Audio, Cloud Embeds, and Age-Gated Video Hosts to optimal extractors.
   */
  const RAW_GROUPS = [
    ['social', 'youtube', false, [
      ['youtube.com', 'YouTube'], ['youtu.be', 'YouTube'], ['m.youtube.com', 'YouTube'],
      ['music.youtube.com', 'YouTube Music'], ['kids.youtube.com', 'YouTube Kids'],
      ['youtube-nocookie.com', 'YouTube Embed']
    ]],
    ['social', 'instagram', true, [
      ['instagram.com', 'Instagram Reels'], ['www.instagram.com', 'Instagram Reels'],
      ['m.instagram.com', 'Instagram Reels'], ['instagr.am', 'Instagram Reels'],
      ['ddinstagram.com', 'Instagram Mirror'], ['kkinstagram.com', 'Instagram Mirror'],
      ['threads.net', 'Threads'], ['www.threads.net', 'Threads'], ['threads.com', 'Threads']
    ]],
    ['social', 'tiktok', true, [
      ['tiktok.com', 'TikTok'], ['vm.tiktok.com', 'TikTok'], ['vt.tiktok.com', 'TikTok'],
      ['m.tiktok.com', 'TikTok'], ['douyin.com', 'Douyin'], ['iesdouyin.com', 'Douyin'],
      ['kwai.com', 'Kwai'], ['kuaishou.com', 'Kuaishou'], ['likee.video', 'Likee'],
      ['sharechat.com', 'ShareChat'], ['mojapp.in', 'Moj'], ['chingari.io', 'Chingari'],
      ['triller.co', 'Triller'], ['clapperapp.com', 'Clapper'], ['lemon8-app.com', 'Lemon8'],
      ['snapchat.com', 'Snapchat Spotlight'], ['story.snapchat.com', 'Snapchat'],
      ['t.snapchat.com', 'Snapchat'], ['bereal.com', 'BeReal'], ['fanbase.app', 'Fanbase']
    ]],
    ['social', 'reddit', false, [
      ['reddit.com', 'Reddit'], ['old.reddit.com', 'Reddit'], ['new.reddit.com', 'Reddit'],
      ['redd.it', 'Reddit'], ['v.redd.it', 'Reddit Video'], ['rxddit.com', 'Reddit'],
      ['vxreddit.com', 'Reddit'], ['teddit.net', 'Reddit Mirror'], ['redlib.catsarch.com', 'Reddit']
    ]],
    ['social', 'pinterest', true, [
      ['pinterest.com', 'Pinterest'], ['pin.it', 'Pinterest'], ['pinterest.co.uk', 'Pinterest'],
      ['pinterest.ca', 'Pinterest'], ['pinterest.de', 'Pinterest'], ['pinterest.fr', 'Pinterest'],
      ['pinterest.jp', 'Pinterest'], ['pinterest.es', 'Pinterest'], ['pinterest.it', 'Pinterest'],
      ['in.pinterest.com', 'Pinterest India']
    ]],
    ['social', 'xtwitter', false, [
      ['x.com', 'X / Twitter'], ['twitter.com', 'Twitter'], ['mobile.twitter.com', 'Twitter'],
      ['fxtwitter.com', 'X Video'], ['vxtwitter.com', 'X Video'], ['fixupx.com', 'X Video'],
      ['nitter.net', 'Nitter'], ['nitter.poast.org', 'Nitter'], ['nitter.privacydev.net', 'Nitter']
    ]],
    ['social', 'meta_social', false, [
      ['facebook.com', 'Facebook'], ['fb.watch', 'Facebook Watch'], ['m.facebook.com', 'Facebook'],
      ['web.facebook.com', 'Facebook'], ['l.facebook.com', 'Facebook'], ['fdown.net', 'Facebook Video']
    ]],
    ['social', 'generic', false, [
      ['bsky.app', 'Bluesky'], ['mastodon.social', 'Mastodon'], ['mastodon.online', 'Mastodon'],
      ['mstdn.social', 'Mastodon'], ['fosstodon.org', 'Mastodon'], ['tumblr.com', 'Tumblr'],
      ['linkedin.com', 'LinkedIn'], ['quora.com', 'Quora'], ['vk.com', 'VK Video'],
      ['vkvideo.ru', 'VK Video'], ['ok.ru', 'OK.ru'], ['odnoklassniki.ru', 'OK.ru'],
      ['weibo.com', 'Weibo'], ['weibo.cn', 'Weibo'], ['xiaohongshu.com', 'Xiaohongshu'],
      ['xhslink.com', 'Xiaohongshu'], ['mewe.com', 'MeWe'], ['minds.com', 'Minds'],
      ['gab.com', 'Gab'], ['truthsocial.com', 'Truth Social'], ['gettr.com', 'Gettr'],
      ['cohost.org', 'Cohost'], ['misskey.io', 'Misskey'], ['plurk.com', 'Plurk'],
      ['pixiv.net', 'Pixiv Ugoira'], ['deviantart.com', 'DeviantArt'], ['artstation.com', 'ArtStation'],
      ['behance.net', 'Behance'], ['dribbble.com', 'Dribbble'], ['flickr.com', 'Flickr'],
      ['500px.com', '500px'], ['t.me', 'Telegram Media'], ['discord.com', 'Discord CDN'],
      ['cdn.discordapp.com', 'Discord Media']
    ]],
    ['video', 'vimeo', false, [
      ['vimeo.com', 'Vimeo'], ['player.vimeo.com', 'Vimeo Embed']
    ]],
    ['video', 'dailymotion', false, [
      ['dailymotion.com', 'Dailymotion'], ['dai.ly', 'Dailymotion'], ['geo.dailymotion.com', 'Dailymotion']
    ]],
    ['video', 'streamable', false, [
      ['streamable.com', 'Streamable']
    ]],
    ['video', 'redgifs', true, [
      ['redgifs.com', 'Redgifs'], ['v3.redgifs.com', 'Redgifs'], ['gifdeliverynetwork.com', 'Redgifs']
    ]],
    ['video', 'generic', false, [
      ['rumble.com', 'Rumble'], ['odysee.com', 'Odysee'], ['lbry.tv', 'Odysee'],
      ['bitchute.com', 'BitChute'], ['brighteon.com', 'Brighteon'], ['ugetube.com', 'UgeTube'],
      ['peertube.tv', 'PeerTube'], ['framatube.org', 'PeerTube'], ['tilvids.com', 'TILvids'],
      ['diode.zone', 'Diode Zone'], ['tube.kockatoo.org', 'PeerTube'], ['peertube.linuxrocks.online', 'PeerTube'],
      ['3speak.tv', '3Speak'], ['dtube.video', 'DTube'], ['veoh.com', 'Veoh'],
      ['metacafe.com', 'Metacafe'], ['newgrounds.com', 'Newgrounds'], ['ebaumsworld.com', 'eBaums'],
      ['worldstarhiphop.com', 'WorldStar'], ['worldstar.com', 'WorldStar'], ['imgur.com', 'Imgur'],
      ['i.imgur.com', 'Imgur'], ['giphy.com', 'Giphy'], ['tenor.com', 'Tenor'],
      ['coub.com', 'Coub'], ['streamja.com', 'Streamja'], ['streamff.com', 'Streamff'],
      ['streamin.me', 'Streamin'], ['streamgg.com', 'Streamgg'], ['clips.gg', 'Clips.gg'],
      ['medal.tv', 'Medal.tv'], ['plays.tv', 'Plays.tv'], ['outplayed.tv', 'Outplayed'],
      ['archive.org', 'Internet Archive'], ['commons.wikimedia.org', 'Wikimedia'],
      ['ted.com', 'TED Talks'], ['ed.ted.com', 'TED-Ed'], ['khanacademy.org', 'Khan Academy'],
      ['coursera.org', 'Coursera'], ['udemy.com', 'Udemy'], ['skillshare.com', 'Skillshare'],
      ['edx.org', 'edX'], ['udacity.com', 'Udacity'], ['ocw.mit.edu', 'MIT OCW'],
      ['loom.com', 'Loom'], ['wistia.com', 'Wistia'], ['fast.wistia.net', 'Wistia Embed'],
      ['vidyard.com', 'Vidyard'], ['brightcove.com', 'Brightcove'], ['players.brightcove.net', 'Brightcove'],
      ['jwplayer.com', 'JW Player'], ['cdn.jwplayer.com', 'JW Player'], ['kaltura.com', 'Kaltura'],
      ['sproutvideo.com', 'SproutVideo'], ['panopto.com', 'Panopto'], ['cloudflarestream.com', 'Cloudflare Stream'],
      ['videodelivery.net', 'Cloudflare Stream'], ['b-cdn.net', 'Bunny CDN'], ['mediadelivery.net', 'Bunny Stream'],
      ['mux.com', 'Mux'], ['stream.mux.com', 'Mux'], ['dacast.com', 'Dacast'],
      ['gumlet.io', 'Gumlet'], ['frame.io', 'Frame.io'], ['descript.com', 'Descript'],
      ['riverside.fm', 'Riverside'], ['viddler.com', 'Viddler'], ['voohd.com', 'VooHD'],
      ['screenrec.com', 'ScreenRec'], ['screencast-o-matic.com', 'ScreenPal'], ['screenpal.com', 'ScreenPal'],
      ['screencast.com', 'Screencast'], ['jumpshare.com', 'Jumpshare'], ['berrycast.com', 'Berrycast']
    ]],
    ['live', 'generic', false, [
      ['twitch.tv', 'Twitch'], ['clips.twitch.tv', 'Twitch Clips'], ['m.twitch.tv', 'Twitch'],
      ['kick.com', 'Kick'], ['trovo.live', 'Trovo'], ['dlive.tv', 'DLive'],
      ['nimo.tv', 'NimoTV'], ['afreecatv.com', 'SOOP / AfreecaTV'], ['sooplive.co.kr', 'SOOP'],
      ['chzzk.naver.com', 'Chzzk'], ['twitcasting.tv', 'TwitCasting'], ['showroom-live.com', 'SHOWROOM'],
      ['mirrativ.com', 'Mirrativ'], ['bigo.tv', 'Bigo Live'], ['younow.com', 'YouNow'],
      ['tango.me', 'Tango Live'], ['openrec.tv', 'OPENREC'], ['mildom.com', 'Mildom'],
      ['restream.io', 'Restream'], ['caffeine.tv', 'Caffeine'], ['own3d.tv', 'OWN3D'],
      ['theta.tv', 'THETA.tv'], ['picarto.tv', 'Picarto'], ['vaughn.live', 'Vaughn Live'],
      ['mixlr.com', 'Mixlr'], ['speedrun.com', 'Speedrun VODs'], ['ign.com', 'IGN Video'],
      ['gamespot.com', 'GameSpot'], ['pcgamer.com', 'PC Gamer'], ['polygon.com', 'Polygon'],
      ['kotaku.com', 'Kotaku'], ['giantbomb.com', 'Giant Bomb'], ['roosterteeth.com', 'Rooster Teeth']
    ]],
    ['audio', 'generic', false, [
      ['soundcloud.com', 'SoundCloud'], ['on.soundcloud.com', 'SoundCloud'], ['m.soundcloud.com', 'SoundCloud'],
      ['mixcloud.com', 'Mixcloud'], ['bandcamp.com', 'Bandcamp'], ['audiomack.com', 'Audiomack'],
      ['hearthis.at', 'Hearthis.at'], ['audius.co', 'Audius'], ['jamendo.com', 'Jamendo'],
      ['freesound.org', 'Freesound'], ['reverbnation.com', 'ReverbNation'], ['genius.com', 'Genius'],
      ['shazam.com', 'Shazam'], ['podbean.com', 'Podbean'], ['buzzsprout.com', 'Buzzsprout'],
      ['libsyn.com', 'Libsyn'], ['spreaker.com', 'Spreaker'], ['castbox.fm', 'Castbox'],
      ['pocketcasts.com', 'Pocket Casts'], ['overcast.fm', 'Overcast'], ['simplecast.com', 'Simplecast'],
      ['transistor.fm', 'Transistor'], ['tunein.com', 'TuneIn'], ['iheart.com', 'iHeartRadio'],
      ['radio.net', 'Radio.net'], ['di.fm', 'DI.fm'], ['somafm.com', 'SomaFM'],
      ['npr.org', 'NPR Audio'], ['archive.org/details/audio', 'Archive Audio']
    ]],
    ['news', 'generic', false, [
      ['bbc.com', 'BBC Video'], ['bbc.co.uk', 'BBC Video'], ['cnn.com', 'CNN Video'],
      ['edition.cnn.com', 'CNN Video'], ['msnbc.com', 'MSNBC'], ['cnbc.com', 'CNBC'],
      ['foxnews.com', 'Fox News'], ['foxbusiness.com', 'Fox Business'], ['aljazeera.com', 'Al Jazeera'],
      ['reuters.com', 'Reuters'], ['apnews.com', 'AP News'], ['bloomberg.com', 'Bloomberg'],
      ['yahoo.com', 'Yahoo Video'], ['news.yahoo.com', 'Yahoo News'], ['aol.com', 'AOL Video'],
      ['nytimes.com', 'NYTimes Video'], ['washingtonpost.com', 'WaPo Video'], ['theguardian.com', 'Guardian'],
      ['vice.com', 'VICE'], ['vox.com', 'Vox'], ['theverge.com', 'The Verge'],
      ['wired.com', 'WIRED'], ['techcrunch.com', 'TechCrunch'], ['cnet.com', 'CNET'],
      ['engadget.com', 'Engadget'], ['arstechnica.com', 'Ars Technica'], ['mashable.com', 'Mashable'],
      ['buzzfeed.com', 'BuzzFeed'], ['cbsnews.com', 'CBS News'], ['nbcnews.com', 'NBC News'],
      ['abcnews.go.com', 'ABC News'], ['pbs.org', 'PBS'], ['c-span.org', 'C-SPAN'],
      ['nasa.gov', 'NASA TV'], ['plus.nasa.gov', 'NASA+'], ['esa.int', 'ESA WebTV'],
      ['nationalgeographic.com', 'Nat Geo'], ['discovery.com', 'Discovery'], ['history.com', 'History'],
      ['arte.tv', 'ARTE'], ['france24.com', 'France 24'], ['dw.com', 'DW News'],
      ['euronews.com', 'Euronews'], ['sky.com', 'Sky News'], ['news.sky.com', 'Sky News'],
      ['cbc.ca', 'CBC'], ['globalnews.ca', 'Global News'], ['abc.net.au', 'ABC Australia'],
      ['sbs.com.au', 'SBS'], ['nhk.or.jp', 'NHK'], ['3.nhk.or.jp', 'NHK World'],
      ['nba.com', 'NBA Video'], ['nfl.com', 'NFL Video'], ['mlb.com', 'MLB Video'],
      ['nhl.com', 'NHL Video'], ['ufc.com', 'UFC'], ['wwe.com', 'WWE'],
      ['espn.com', 'ESPN'], ['skysports.com', 'Sky Sports'], ['redbull.com', 'Red Bull TV'],
      ['olympics.com', 'Olympics'], ['fifa.com', 'FIFA'], ['uefa.com', 'UEFA'],
      ['eurosport.com', 'Eurosport'], ['onefootball.com', 'OneFootball'], ['goal.com', 'Goal'],
      ['motorsport.com', 'Motorsport'], ['formula1.com', 'Formula 1'], ['motogp.com', 'MotoGP'],
      ['pinkbike.com', 'Pinkbike'], ['snowboarder.com', 'Snowboarder']
    ]],
    ['asian', 'generic', false, [
      ['bilibili.com', 'Bilibili'], ['b23.tv', 'Bilibili'], ['bilibili.tv', 'Bilibili Global'],
      ['nicovideo.jp', 'Niconico'], ['nico.ms', 'Niconico'], ['acfun.cn', 'AcFun'],
      ['abema.tv', 'ABEMA'], ['tver.jp', 'TVer'], ['youku.com', 'Youku'],
      ['v.youku.com', 'Youku'], ['tudou.com', 'Tudou'], ['iqiyi.com', 'iQIYI'],
      ['iq.com', 'iQIYI'], ['wetv.vip', 'WeTV'], ['v.qq.com', 'Tencent Video'],
      ['mgtv.com', 'MangoTV'], ['tv.sohu.com', 'Sohu TV'], ['tv.naver.com', 'Naver TV'],
      ['tv.kakao.com', 'Kakao TV'], ['weverse.io', 'Weverse'], ['viki.com', 'Rakuten Viki'],
      ['viu.com', 'Viu'], ['linetv.tw', 'LINE TV'], ['ani-one-asia.com', 'Ani-One'],
      ['muse-asia.com', 'Muse Asia'], ['crunchyroll.com', 'Crunchyroll'], ['hidive.com', 'HIDIVE'],
      ['funimation.com', 'Crunchyroll'], ['myanimelist.net', 'MAL Trailers'], ['anilist.co', 'AniList'],
      ['rutube.ru', 'Rutube'], ['my.mail.ru', 'Mail.ru Video'], ['yandex.ru', 'Yandex Video'],
      ['dzen.ru', 'Dzen Video'], ['cda.pl', 'CDA.pl'], ['videa.hu', 'Videa'],
      ['stream.cz', 'Stream.cz'], ['novinky.cz', 'Novinky'], ['idnes.cz', 'iDNES'],
      ['mediaklikk.hu', 'Mediaklikk'], ['joj.sk', 'JOJ'], ['iprima.cz', 'iPrima'],
      ['hotstar.com', 'Hotstar Clips'], ['jiocinema.com', 'JioCinema'], ['sonyliv.com', 'SonyLIV'],
      ['zee5.com', 'ZEE5'], ['mxplayer.in', 'MX Player'], ['altbalaji.com', 'ALTBalaji'],
      ['shemaroome.com', 'ShemarooMe'], ['erosnow.com', 'Eros Now'], ['hoichoi.tv', 'Hoichoi']
    ]],
    ['cloud', 'generic', false, [
      ['drive.google.com', 'Google Drive'], ['docs.google.com', 'Google Docs'], ['dropbox.com', 'Dropbox'],
      ['dl.dropboxusercontent.com', 'Dropbox Direct'], ['box.com', 'Box'], ['onedrive.live.com', 'OneDrive'],
      ['1drv.ms', 'OneDrive'], ['mediafire.com', 'MediaFire'], ['mega.nz', 'MEGA'],
      ['pcloud.com', 'pCloud'], ['terabox.com', 'TeraBox'], ['1024terabox.com', 'TeraBox'],
      ['pixeldrain.com', 'PixelDrain'], ['gofile.io', 'GoFile'], ['krakenfiles.com', 'KrakenFiles'],
      ['bunkr.si', 'Bunkr'], ['bunkr.sk', 'Bunkr'], ['bunkr.cr', 'Bunkr'],
      ['cyberfile.me', 'CyberFile'], ['streamtape.com', 'Streamtape'], ['strcloud.link', 'Streamtape'],
      ['doodstream.com', 'DoodStream'], ['dood.re', 'DoodStream'], ['dood.ws', 'DoodStream'],
      ['dood.yt', 'DoodStream'], ['ds2play.com', 'DoodStream'], ['mixdrop.co', 'MixDrop'],
      ['mixdrop.ag', 'MixDrop'], ['mixdrop.to', 'MixDrop'], ['filemoon.sx', 'Filemoon'],
      ['filemoon.to', 'Filemoon'], ['vidhide.com', 'VidHide'], ['vidhidepro.com', 'VidHide'],
      ['streamwish.to', 'StreamWish'], ['wishfast.top', 'StreamWish'], ['voe.sx', 'VOE'],
      ['upstream.to', 'Upstream'], ['vidsrc.to', 'VidSrc'], ['vidsrc.xyz', 'VidSrc'],
      ['vidsrc.me', 'VidSrc'], ['megacloud.tv', 'MegaCloud'], ['rapid-cloud.co', 'RapidCloud'],
      ['filelions.to', 'FileLions'], ['lulustream.com', 'LuluStream'], ['streamsb.com', 'StreamSB'],
      ['sendvid.com', 'SendVid'], ['mp4upload.com', 'Mp4Upload'], ['yourupload.com', 'YourUpload'],
      ['video.sibnet.ru', 'Sibnet'], ['vidmoly.to', 'Vidmoly'], ['uqload.to', 'Uqload'],
      ['uqload.cx', 'Uqload'], ['vidoza.net', 'Vidoza'], ['netu.tv', 'Netu'],
      ['waaw.to', 'Waaw'], ['highload.to', 'Highload'], ['usersdrive.com', 'UsersDrive'],
      ['hexupload.net', 'HexUpload'], ['streamzz.to', 'Streamz'], ['vembed.to', 'VEmbed'],
      ['vtube.network', 'vTube'], ['okru.embed', 'OK Embed'], ['embed.su', 'Embed.su']
    ]],
    ['adult', 'adult', false, [
      ['pornhub.com', 'Pornhub'], ['www.pornhub.com', 'Pornhub'], ['rt.pornhub.com', 'Pornhub'],
      ['pornhubpremium.com', 'Pornhub Premium'], ['thumbzilla.com', 'Thumbzilla'],
      ['xhamster.com', 'xHamster'], ['xhamster.desi', 'xHamster'], ['xhamster19.com', 'xHamster'],
      ['xhamster.xxx', 'xHamster'], ['xhamster42.desi', 'xHamster'], ['xhamsterlive.com', 'xHamsterLive'],
      ['xvideos.com', 'XVideos'], ['www.xvideos.com', 'XVideos'], ['xvideos2.com', 'XVideos'],
      ['xvideos3.com', 'XVideos'], ['xvideos.es', 'XVideos'], ['xnxx.com', 'XNXX'],
      ['www.xnxx.com', 'XNXX'], ['xnxx.tv', 'XNXX'], ['xnxx2.com', 'XNXX'],
      ['redtube.com', 'RedTube'], ['youporn.com', 'YouPorn'], ['tube8.com', 'Tube8'],
      ['spankbang.com', 'SpankBang'], ['la.spankbang.com', 'SpankBang'], ['m.spankbang.com', 'SpankBang'],
      ['eporner.com', 'Eporner'], ['beeg.com', 'Beeg'], ['porntrex.com', 'PornTrex'],
      ['hqporner.com', 'HQPorner'], ['youjizz.com', 'YouJizz'], ['tnaflix.com', 'Tnaflix'],
      ['empflix.com', 'Empflix'], ['sunporno.com', 'SunPorno'], ['drtuber.com', 'DrTuber'],
      ['nuvid.com', 'NuVid'], ['keezmovies.com', 'KeezMovies'], ['extasy.com', 'Extasy'],
      ['motherless.com', 'Motherless'], ['thisvid.com', 'ThisVid'], ['heavy-r.com', 'Heavy-R'],
      ['efukt.com', 'Efukt'], ['porn.com', 'Porn.com'], ['pornone.com', 'PornOne'],
      ['gotporn.com', 'GotPorn'], ['txxx.com', 'Txxx'], ['vxxx.com', 'Vxxx'],
      ['hclips.com', 'HClips'], ['upornia.com', 'Upornia'], ['hotmovs.com', 'HotMovs'],
      ['pornhd.com', 'PornHD'], ['perfectgirls.net', 'PerfectGirls'], ['xozilla.com', 'XoZilla'],
      ['porn300.com', 'Porn300'], ['sxyprn.com', 'SxyPrn'], ['3movs.com', '3Movs'],
      ['analdin.com', 'Analdin'], ['javhd.com', 'JAVHD'], ['javmost.com', 'JavMost'],
      ['missav.com', 'MissAV'], ['missav.ws', 'MissAV'], ['jable.tv', 'Jable.tv'],
      ['supjav.com', 'Supjav'], ['hanime.tv', 'Hanime.tv'], ['hentaihaven.xxx', 'HentaiHaven'],
      ['rule34video.com', 'Rule34Video'], ['e621.net', 'e621 Video'], ['kemono.su', 'Kemono'],
      ['coomer.su', 'Coomer'], ['chaturbate.com', 'Chaturbate'], ['stripchat.com', 'Stripchat'],
      ['bongacams.com', 'BongaCams'], ['camsoda.com', 'CamSoda'], ['myfreecams.com', 'MyFreeCams'],
      ['fapello.com', 'Fapello'], ['erome.com', 'Erome'], ['pornpics.com', 'PornPics Video'],
      ['sex.com', 'Sex.com'], ['ixxx.com', 'iXXX'], ['xmoviesforyou.com', 'XMoviesForYou'],
      ['daftsex.com', 'DaftSex'], ['tubegalore.com', 'TubeGalore'], ['fuq.com', 'Fuq'],
      ['alohatube.com', 'AlohaTube'], ['beeg.porn', 'Beeg'], ['noodlemagazine.com', 'NoodleMag'],
      ['vporn.com', 'vPorn'], ['fux.com', 'Fux'], ['bravotube.net', 'BravoTube'],
      ['megatube.xxx', 'MegaTube'], ['pervertium.com', 'Pervertium'], ['voyeurhit.com', 'VoyeurHit'],
      ['hdzog.com', 'HDZog'], ['ok.xxx', 'OK.xxx'], ['zbporn.com', 'ZBPorn'],
      ['iceporn.tv', 'IcePorn'], ['tubewolf.com', 'TubeWolf'], ['cliphunter.com', 'ClipHunter'],
      ['pornerbros.com', 'PornerBros'], ['pornhat.com', 'PornHat'], ['porndish.com', 'PornDish'],
      ['netfapx.com', 'NetFapX'], ['javbangers.com', 'JavBangers'], ['18jav.tv', '18JAV'],
      ['javguru.com', 'JAVGuru'], ['avgle.com', 'Avgle'], ['sextb.net', 'SexTB'],
      ['hpjav.tv', 'HPJav'], ['watchporn.to', 'WatchPorn'], ['shesfreaky.com', 'ShesFreaky'],
      ['bellesa.co', 'Bellesa'], ['pornrewind.com', 'PornRewind'], ['desipapa.com', 'Desipapa'],
      ['indianpornvideos2.com', 'DesiHub'], ['fsiblog.pro', 'FSI'], ['kama.porn', 'Kama'],
      ['tubeperverzija.com', 'Perverzija'], ['pornktube.com', 'PornKTube'], ['porn00.org', 'Porn00'],
      ['4tube.com', '4Tube'], ['fapvid.com', 'FapVid'], ['ah-me.com', 'Ah-Me'],
      ['maturetube.com', 'MatureTube'], ['ghettotube.com', 'GhettoTube'], ['porndoe.com', 'PornDoe'],
      ['letsdoeit.com', 'LetsDoeIt'], ['vivud.com', 'Vivud'], ['xtapes.to', 'XTapes']
    ]]
  ];

  // Expand cleanly into deduplicated registry map + fast searchable list (> 420 sites)
  const SITE_MAP = Object.create(null);
  const SITE_LIST = [];

  for (const [cat, extractor, vertical, entries] of RAW_GROUPS) {
    for (const [domain, name] of entries) {
      const cleanDomain = String(domain).toLowerCase().replace(/^www\./, '');
      if (SITE_MAP[cleanDomain]) continue;
      const item = { domain: cleanDomain, name, cat, extractor, vertical: !!vertical };
      SITE_MAP[cleanDomain] = item;
      SITE_LIST.push(item);
    }
  }

  function lookupSiteProfile(rawUrl) {
    let host = '';
    try {
      host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
    } catch (_) {
      return { domain: 'web', name: 'Web Video', cat: 'video', extractor: 'generic', vertical: false };
    }
    if (SITE_MAP[host]) return SITE_MAP[host];
    // Suffix match (e.g., subdomain.reddit.com, abc.xhamster.desi, cdn.b-cdn.net)
    const parts = host.split('.');
    for (let i = 1; i < parts.length - 1; i++) {
      const candidate = parts.slice(i).join('.');
      if (SITE_MAP[candidate]) return SITE_MAP[candidate];
    }
    for (const entry of SITE_LIST) {
      if (host.includes(entry.domain.split('.')[0]) && entry.domain.split('.')[0].length >= 5) {
        return entry;
      }
    }
    return { domain: host, name: host, cat: 'video', extractor: 'generic', vertical: false };
  }

  global.DOWNBYIT_VIDEO_SITES = SITE_LIST;
  global.DOWNBYIT_SITE_MAP = SITE_MAP;
  global.lookupSiteProfile = lookupSiteProfile;
})(window);
